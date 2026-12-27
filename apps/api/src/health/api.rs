use std::time::Duration;

use crate::state::AppState;
use axum::{extract::State, http::StatusCode};
use sqlx::PgPool;

pub(crate) fn router() -> axum::Router<AppState> {
    include!(concat!(env!("OUT_DIR"), "/health_routes.rs"))
}

async fn health() -> StatusCode {
    StatusCode::OK
}

async fn ready(State(db): State<PgPool>) -> StatusCode {
    let probe = sqlx::query("SELECT 1").execute(&db);
    match tokio::time::timeout(Duration::from_secs(2), probe).await {
        Ok(Ok(_)) => StatusCode::OK,
        _ => StatusCode::SERVICE_UNAVAILABLE,
    }
}
