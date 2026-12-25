use std::time::Duration;

use axum::{extract::State, http::StatusCode};
use sqlx::PgPool;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::state::AppState;

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(health))
        .routes(routes!(ready))
}

#[utoipa::path(get, path = "/health", responses((status = 200, description = "Server is running")))]
async fn health() -> StatusCode {
    StatusCode::OK
}

#[utoipa::path(get, path = "/ready", responses(
    (status = 200, description = "Postgres is reachable"),
    (status = 503, description = "Postgres is unavailable")
))]
async fn ready(State(db): State<PgPool>) -> StatusCode {
    let probe = sqlx::query("SELECT 1").execute(&db);
    match tokio::time::timeout(Duration::from_secs(2), probe).await {
        Ok(Ok(_)) => StatusCode::OK,
        _ => StatusCode::SERVICE_UNAVAILABLE,
    }
}
