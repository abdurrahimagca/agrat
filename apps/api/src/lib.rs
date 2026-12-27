mod account;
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
mod sync;
mod user;

use axum::{Router, http::StatusCode, routing::any};
use tower_http::services::{ServeDir, ServeFile};

/// Shared by all modules participating in a single business operation.
type Tx = sqlx::Transaction<'static, sqlx::Postgres>;

pub fn router(state: state::AppState) -> Router {
    Router::new()
        .merge(health::router())
        .merge(api::router())
        .with_state(state)
        .merge(web())
}

/// The built web app. Its router knows the pages, so any other path gets `index.html`.
/// Unknown API paths and assets from an older build stay 404.
fn web() -> Router {
    const DIST: &str = "apps/web/dist";
    let index = ServeFile::new(format!("{DIST}/index.html"));
    Router::new()
        .route("/auth/{*path}", any(|| async { StatusCode::NOT_FOUND }))
        .route("/sync/{*path}", any(|| async { StatusCode::NOT_FOUND }))
        .nest_service("/assets", ServeDir::new(format!("{DIST}/assets")))
        .fallback_service(ServeDir::new(DIST).fallback(index))
}
