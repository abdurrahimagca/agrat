//! Direct transfers of encrypted chunks. Callers must authorize the upload ID
//! before issuing links. Signed URLs are bearer credentials and must not be logged.
use std::time::Duration;

use axum::http::Method;
use object_store::{
    ObjectStore,
    aws::{AmazonS3, AmazonS3Builder},
    path::Path,
    signer::Signer,
};
use reqwest::Url;
use uuid::Uuid;

use crate::config::S3Config;

const LINK_TTL: Duration = Duration::from_secs(300);

#[derive(Clone)]
pub struct Storage(AmazonS3);

#[derive(Clone, Copy)]
pub struct Chunk {
    pub upload_id: Uuid,
    pub index: u32,
}

pub(crate) struct Upload {
    pub upload_id: Uuid,
    pub chunks: i32,
}

impl Chunk {
    fn path(self) -> Path {
        Path::from(format!("uploads/{}/{}", self.upload_id, self.index))
    }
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
    pub fn new(config: S3Config) -> Result<Self, String> {
        let url = endpoint(&config.endpoint)?;
        let store = AmazonS3Builder::new()
            .with_endpoint(url.origin().ascii_serialization())
            .with_allow_http(url.scheme() == "http")
            .with_bucket_name(config.bucket)
            .with_region(config.region)
            .with_access_key_id(config.access_key_id)
            .with_secret_access_key(config.secret_access_key)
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

    pub(crate) async fn put(&self, chunk: Chunk, bytes: Vec<u8>) -> object_store::Result<()> {
        self.0.put(&chunk.path(), bytes.into()).await?;
        Ok(())
    }

    pub(crate) async fn read(&self, chunk: Chunk) -> object_store::Result<Vec<u8>> {
        Ok(self.0.get(&chunk.path()).await?.bytes().await?.to_vec())
    }

    pub async fn size(&self, chunk: Chunk) -> object_store::Result<u64> {
        Ok(self.0.head(&chunk.path()).await?.size)
    }

    pub async fn delete(&self, chunk: Chunk) -> object_store::Result<()> {
        self.0.delete(&chunk.path()).await
    }

    /// Removes uploads that nothing refers to anymore, without waiting for it.
    pub(crate) fn delete_uploads(&self, uploads: Vec<Upload>) {
        let storage = self.clone();
        tokio::spawn(async move {
            for Upload { upload_id, chunks } in uploads {
                for index in 0..chunks as u32 {
                    if storage.delete(Chunk { upload_id, index }).await.is_err() {
                        eprintln!("Failed to remove an encrypted upload chunk");
                    }
                }
            }
        });
    }
}

#[cfg(test)]
mod tests;
