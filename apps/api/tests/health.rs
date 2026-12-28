mod common;

use agrat_api::router;
use axum::http::StatusCode;
use axum::{body::Body, http::Request, response::Response};
use sqlx::PgPool;
use tower::ServiceExt;

use common::state;

async fn get(pool: &PgPool, path: &str) -> Response {
    let request = Request::get(path).body(Body::empty()).unwrap();
    router(state(pool.clone())).oneshot(request).await.unwrap()
}

async fn get_status(pool: &PgPool, path: &str) -> StatusCode {
    get(pool, path).await.status()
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
    for path in ["/auth/missing", "/assets/missing.js", "/engines/missing.js"] {
        assert_eq!(get_status(&pool, path).await, StatusCode::NOT_FOUND);
    }
}

/// Their names never change, so a cached copy would keep browsers on an old build.
#[tokio::test]
async fn pages_and_the_service_worker_are_checked_for_updates() {
    let pool = PgPool::connect_lazy("postgres://localhost/agrat").unwrap();
    for path in ["/", "/sign-in", "/index.html", "/sw.js"] {
        assert_eq!(
            get(&pool, path).await.headers()["cache-control"],
            "no-cache"
        );
    }
}

/// Books are pages of the app's own origin, so this is all that keeps their scripts from running.
#[tokio::test]
async fn pages_only_run_scripts_of_the_app() {
    let pool = PgPool::connect_lazy("postgres://localhost/agrat").unwrap();
    for path in ["/", "/notes/missing"] {
        let response = get(&pool, path).await;
        let policy = response.headers()["content-security-policy"]
            .to_str()
            .unwrap();
        let scripts = policy
            .split("; ")
            .find(|rule| rule.starts_with("script-src "));
        assert_eq!(scripts, Some("script-src 'self' 'wasm-unsafe-eval'"));
    }
}
