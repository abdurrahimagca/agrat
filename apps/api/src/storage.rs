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
mod tests {
    use super::*;

    #[test]
    fn requires_secure_origin_except_for_local_development() {
        assert!(endpoint("http://127.0.0.1:8333").is_ok());
        assert!(endpoint("https://example.com/").is_ok());
        for invalid in [
            "http://example.com",
            "https://example.com/bucket",
            "https://user:pass@example.com",
            "https://example.com/?key=1",
        ] {
            assert!(endpoint(invalid).is_err());
        }
    }

    #[tokio::test]
    #[ignore = "requires a disposable S3 bucket"]
    async fn direct_chunk_transfer() {
        let store = Storage::from_env().unwrap();
        let chunk = Chunk {
            upload_id: Uuid::new_v4(),
            index: 7,
        };
        let client = reqwest::Client::new();
        let put = store.upload_url(chunk).await.unwrap();
        assert!(
            put.query_pairs()
                .any(|(k, v)| k == "X-Amz-Expires" && v == "300")
        );
        let other = store.upload_url(Chunk { index: 8, ..chunk }).await.unwrap();
        assert_ne!(put.path(), other.path());
        let get = store.download_url(chunk).await.unwrap();
        assert_eq!(get.path(), put.path());
        let data = vec![0, 255, 42, 17];
        for _ in 0..2 {
            let response = client
                .put(put.clone())
                .body(data.clone())
                .send()
                .await
                .unwrap();
            assert!(
                response.status().is_success(),
                "PUT failed: {}",
                response.status()
            );
        }
        assert_eq!(store.size(chunk).await.unwrap(), data.len() as u64);
        let response = client.get(get.clone()).send().await.unwrap();
        assert_eq!(response.bytes().await.unwrap(), data);
        let mut unsigned = get;
        unsigned.set_query(None);
        assert!(
            client
                .get(unsigned)
                .send()
                .await
                .unwrap()
                .status()
                .is_client_error()
        );
        store.delete(chunk).await.unwrap();
        assert!(matches!(
            store.size(chunk).await,
            Err(object_store::Error::NotFound { .. })
        ));
    }
}
