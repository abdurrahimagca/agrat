pub mod storage;

use std::time::Duration;

use axum::{Router, extract::State, http::StatusCode, routing::get};
use sqlx::PgPool;
use utoipa::OpenApi;

#[derive(OpenApi)]
#[openapi(paths(health, ready))]
pub struct ApiDoc;

pub fn router(pool: PgPool) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/ready", get(ready))
        .with_state(pool)
}

#[utoipa::path(get, path = "/health", responses((status = 200, description = "Server is running")))]
async fn health() -> StatusCode {
    StatusCode::OK
}

#[utoipa::path(get, path = "/ready", responses(
    (status = 200, description = "Postgres is reachable"),
    (status = 503, description = "Postgres is unavailable")
))]
async fn ready(State(pool): State<PgPool>) -> StatusCode {
    let probe = sqlx::query("SELECT 1").execute(&pool);
    match tokio::time::timeout(Duration::from_secs(2), probe).await {
        Ok(Ok(_)) => StatusCode::OK,
        _ => StatusCode::SERVICE_UNAVAILABLE,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;

    async fn get_status(pool: &PgPool, path: &str) -> StatusCode {
        let request = Request::get(path).body(Body::empty()).unwrap();
        router(pool.clone())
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
}
