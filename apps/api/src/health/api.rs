use std::time::Duration;

use crate::state::AppState;
use axum::{Router, extract::State, http::StatusCode, routing::get};
use sqlx::PgPool;

pub(crate) fn router() -> Router<AppState> {
    Router::new()
        .route("/health", get(health))
        .route("/ready", get(ready))
}

async fn health() -> StatusCode {
    StatusCode::OK
}

async fn ready(State(db): State<PgPool>) -> StatusCode {
    let probe = super::repository::ping(&db);
    match tokio::time::timeout(Duration::from_secs(2), probe).await {
        Ok(Ok(_)) => StatusCode::OK,
        _ => StatusCode::SERVICE_UNAVAILABLE,
    }
}
