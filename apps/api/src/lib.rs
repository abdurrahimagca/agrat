mod api;
mod attempts;
pub mod auth;
pub mod config;
mod contract;
mod crypto;
mod device;
mod enrollment;
mod error;
mod health;
mod invite;
mod recovery;
mod session;
mod signin;
mod signup;
pub mod state;
pub mod storage;
mod user;

use axum::Router;
use tower_http::services::ServeDir;

/// Shared by all modules participating in a single business operation.
type Tx = sqlx::Transaction<'static, sqlx::Postgres>;

pub fn router(state: state::AppState) -> Router {
    Router::new()
        .merge(health::router())
        .merge(api::router())
        .with_state(state)
        .fallback_service(ServeDir::new("apps/web/dist"))
}
