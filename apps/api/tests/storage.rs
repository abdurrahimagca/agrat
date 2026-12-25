use agrat_api::{
    config::S3Config,
    storage::{Chunk, Storage},
};
use uuid::Uuid;

#[tokio::test]
#[ignore = "requires a disposable S3 bucket"]
async fn direct_chunk_transfer() {
    let store = Storage::new(S3Config::from_env().unwrap()).unwrap();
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
