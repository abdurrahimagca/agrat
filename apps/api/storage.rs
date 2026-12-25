//! Direct transfers of encrypted chunks. Callers must authorize the upload ID
//! before issuing links. Signed URLs are bearer credentials and must not be logged.
use std::{env, time::Duration};

use axum::http::Method;
use object_store::{
    ObjectStore,
    aws::{AmazonS3, AmazonS3Builder},
    path::Path,
    signer::Signer,
};
use reqwest::Url;
use uuid::Uuid;

const LINK_TTL: Duration = Duration::from_secs(300);

#[derive(Clone)]
pub struct Storage(AmazonS3);

#[derive(Clone, Copy)]
pub struct Chunk {
    pub upload_id: Uuid,
    pub index: u32,
}

impl Chunk {
    fn path(self) -> Path {
        Path::from(format!("uploads/{}/{}", self.upload_id, self.index))
    }
}

fn required(name: &str) -> Result<String, String> {
    env::var(name)
        .ok()
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(|| format!("{name} is required"))
}

fn endpoint(value: &str) -> Result<Url, String> {
    let url = Url::parse(value).map_err(|_| "Invalid S3_ENDPOINT")?;
    let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if !(url.scheme() == "https" || local && url.scheme() == "http")
        || !url.username().is_empty()
        || url.password().is_some()
        || url.path() != "/"
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("S3_ENDPOINT must be an HTTPS origin (HTTP allowed on loopback)".into());
    }
    Ok(url)
}

impl Storage {
    pub fn from_env() -> Result<Self, String> {
        let url = endpoint(&required("S3_ENDPOINT")?)?;
        let store = AmazonS3Builder::new()
            .with_endpoint(url.origin().ascii_serialization())
            .with_allow_http(url.scheme() == "http")
            .with_bucket_name(required("S3_BUCKET")?)
            .with_region(required("S3_REGION")?)
            .with_access_key_id(required("S3_ACCESS_KEY_ID")?)
            .with_secret_access_key(required("S3_SECRET_ACCESS_KEY")?)
            .build()
            .map_err(|_| "Invalid S3 configuration")?;
        Ok(Self(store))
    }

    pub async fn upload_url(&self, chunk: Chunk) -> object_store::Result<Url> {
        self.0
            .signed_url(Method::PUT, &chunk.path(), LINK_TTL)
            .await
    }

    pub async fn download_url(&self, chunk: Chunk) -> object_store::Result<Url> {
        self.0
            .signed_url(Method::GET, &chunk.path(), LINK_TTL)
            .await
    }

    pub async fn size(&self, chunk: Chunk) -> object_store::Result<u64> {
        Ok(self.0.head(&chunk.path()).await?.size)
    }

    pub async fn delete(&self, chunk: Chunk) -> object_store::Result<()> {
        self.0.delete(&chunk.path()).await
    }
}

#[cfg(test)]
mod tests;
