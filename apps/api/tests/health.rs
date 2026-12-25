use agrat_api::{config::S3Config, router, state::AppState, storage::Storage};
use axum::http::StatusCode;
use axum::{body::Body, http::Request};
use sqlx::PgPool;
use tower::ServiceExt;

fn state(db: PgPool) -> AppState {
    let storage = Storage::new(S3Config {
        endpoint: "http://127.0.0.1:8333".into(),
        bucket: "unused".into(),
        region: "us-east-1".into(),
        access_key_id: "unused".into(),
        secret_access_key: "unused".into(),
    })
    .unwrap();
    AppState { db, storage }
}

async fn get_status(pool: &PgPool, path: &str) -> StatusCode {
    let request = Request::get(path).body(Body::empty()).unwrap();
    router(state(pool.clone()))
        .oneshot(request)
        .await
        .unwrap()
        .status()
}

#[tokio::test]
async fn database_outage_only_affects_readiness() {
    let pool = PgPool::connect_lazy("postgres://localhost/agrat").unwrap();
    pool.close().await;
    assert_eq!(get_status(&pool, "/health").await, StatusCode::OK);
    assert_eq!(
        get_status(&pool, "/ready").await,
        StatusCode::SERVICE_UNAVAILABLE
    );
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn ready_after_migration(pool: PgPool) {
    let exists: bool = sqlx::query_scalar("SELECT to_regnamespace('agrat') IS NOT NULL")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(exists);
    assert_eq!(get_status(&pool, "/ready").await, StatusCode::OK);
}
