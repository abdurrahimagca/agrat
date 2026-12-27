pub mod auth;
pub mod config;
mod health;
pub mod state;
pub mod storage;
mod totp;

use axum::Router;
use tower_http::services::ServeDir;

pub fn router(state: state::AppState) -> Router {
    Router::new()
        .merge(health::router())
        .merge(auth::router())
        .with_state(state)
        .fallback_service(ServeDir::new("apps/web/dist"))
}
