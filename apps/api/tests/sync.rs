mod accounts;
mod common;

use accounts::{Reply, send, sign_up};
use axum::http::{Method, StatusCode};
use data_encoding::BASE64;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

struct Device {
    db: PgPool,
    bearer: String,
    account: Value,
}

impl Device {
    async fn new(db: PgPool) -> Self {
        let (_, token) = sign_up(&db).await;
        let bearer = format!("Bearer {token}");
        let owner: Uuid = sqlx::query_scalar("SELECT id FROM agrat.users ORDER BY id")
            .fetch_one(&db)
            .await
            .unwrap();
        let account = json!({"owner": owner, "account_key_version": 1});
        Self {
            db,
            bearer,
            account,
        }
    }

    async fn post(&self, path: &str, mut body: Value) -> Reply {
        body["account"] = self.account.clone();
        let headers = [("authorization", self.bearer.as_str())];
        send(&self.db, Method::POST, path, &headers, Some(body)).await
    }

    /// Writes the generation after `previous` and returns the new head.
    async fn write(&self, id: Uuid, previous: Option<&Value>, more: Value) -> (StatusCode, Value) {
        let generation = previous.map_or(0, |head| head["generation"].as_i64().unwrap()) + 1;
        let head = json!({"id": id, "revision": Uuid::new_v4(), "generation": generation});
        let mut body = write_body(&head, previous);
        body.as_object_mut()
            .unwrap()
            .extend(more.as_object().unwrap().clone());
        (self.post("/sync/write", body).await.status, head)
    }

    /// As if `chunks` chunks had been stored.
    async fn upload(&self, id: Uuid, chunks: i32) {
        sqlx::query("INSERT INTO agrat.uploads SELECT id, $1, $2, $3 FROM agrat.users")
            .bind(id)
            .bind(Uuid::new_v4())
            .bind(chunks)
            .execute(&self.db)
            .await
            .unwrap();
    }

    async fn uploads(&self) -> i64 {
        sqlx::query_scalar("SELECT count(*) FROM agrat.uploads")
            .fetch_one(&self.db)
            .await
            .unwrap()
    }
}

fn write_body(head: &Value, previous: Option<&Value>) -> Value {
    json!({
        "previous": previous.map(|head| &head["revision"]),
        "file": {
            "head": head,
            "locked_key": BASE64.encode(&[1; 61]),
            "payload": BASE64.encode(&[1; 64]),
        },
    })
}

#[sqlx::test]
async fn an_uploaded_file_can_be_renamed_and_deleted(db: PgPool) {
    let device = Device::new(db).await;
    let id = Uuid::new_v4();
    device.upload(id, 3).await;
    let (status, first) = device.write(id, None, json!({"chunks": 3})).await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    // A rename keeps the chunks, and has to say how many there are.
    let (status, _) = device.write(id, Some(&first), json!({})).await;
    assert_eq!(status, StatusCode::CONFLICT);
    let (status, renamed) = device.write(id, Some(&first), json!({"chunks": 3})).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(device.uploads().await, 1);

    // Someone who missed the rename can't delete it.
    let (status, _) = device
        .write(id, Some(&first), json!({"deleted": true}))
        .await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(device.uploads().await, 1);

    let (status, deleted) = device
        .write(id, Some(&renamed), json!({"deleted": true}))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(device.uploads().await, 0);

    // Other devices learn about it from the list.
    let headers = [("authorization", device.bearer.as_str())];
    let account = Some(device.account.clone());
    let list = send(&device.db, Method::POST, "/sync/list", &headers, account).await;
    assert_eq!(list.body, json!([deleted]));

    // Its chunks are gone and can't come back.
    let chunk = json!({"id": id, "index": 0});
    assert_eq!(
        device.post("/sync/download", chunk).await.status,
        StatusCode::NOT_FOUND
    );
    let chunk = json!({"id": id, "index": 0, "payload": BASE64.encode(&[1; 64])});
    assert_eq!(
        device.post("/sync/upload", chunk).await.status,
        StatusCode::CONFLICT
    );

    // The answer may have been lost on the way.
    let mut again = write_body(&deleted, Some(&renamed));
    again["deleted"] = true.into();
    assert_eq!(
        device.post("/sync/write", again).await.status,
        StatusCode::NO_CONTENT
    );
}

#[sqlx::test]
async fn an_unfinished_upload_can_be_cancelled(db: PgPool) {
    let device = Device::new(db).await;
    let id = Uuid::new_v4();
    device.upload(id, 2).await;
    let (status, _) = device.write(id, None, json!({"deleted": true})).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(device.uploads().await, 0);
}
