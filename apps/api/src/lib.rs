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

use axum::{
    Router,
    http::{HeaderValue, StatusCode, header::CONTENT_SECURITY_POLICY},
    routing::any,
};
use tower_http::{
    services::{ServeDir, ServeFile},
    set_header::SetResponseHeaderLayer,
};

/// Shared by all modules participating in a single business operation.
type Tx = sqlx::Transaction<'static, sqlx::Postgres>;

pub fn router(state: state::AppState) -> Router {
    Router::new()
        .merge(health::router())
        .merge(api::router())
        .with_state(state)
        .merge(web())
}

/// Books open inside the app's own origin, next to the unlocked keys. This keeps scripts in a
/// book from running, and its pictures from telling another server that it's being read.
/// Workers and WebAssembly are the app's own.
const POLICY: &str = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; \
    style-src 'self' 'unsafe-inline' blob:; img-src 'self' blob: data:; \
    font-src 'self' blob: data:; media-src 'self' blob:; frame-src blob:; \
    connect-src 'self' blob: data:; worker-src 'self'; object-src 'none'; base-uri 'none'; \
    form-action 'self'; frame-ancestors 'self'";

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
        .layer(SetResponseHeaderLayer::overriding(
            CONTENT_SECURITY_POLICY,
            HeaderValue::from_static(POLICY),
        ))
}
