use agrat_api::{auth::AuthKeys, config::S3Config, state::AppState, storage::Storage};
use sqlx::PgPool;

pub fn state(db: PgPool) -> AppState {
    state_with(db, "http://127.0.0.1:8333")
}

pub fn state_with(db: PgPool, s3: &str) -> AppState {
    let storage = Storage::new(S3Config {
        endpoint: s3.into(),
        bucket: "unused".into(),
        region: "us-east-1".into(),
        access_key_id: "unused".into(),
        secret_access_key: "unused".into(),
    })
    .unwrap();
    AppState {
        db,
        storage,
        auth: AuthKeys::new(&[7; 32]),
    }
}
