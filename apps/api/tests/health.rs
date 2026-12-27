mod common;

use agrat_api::router;
use axum::http::StatusCode;
use axum::{body::Body, http::Request};
use sqlx::PgPool;
use tower::ServiceExt;

use common::state;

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

#[tokio::test]
async fn unknown_api_paths_and_assets_are_not_pages() {
    let pool = PgPool::connect_lazy("postgres://localhost/agrat").unwrap();
    pool.close().await;
    for path in ["/auth/missing", "/assets/missing.js"] {
        assert_eq!(get_status(&pool, path).await, StatusCode::NOT_FOUND);
    }
}
