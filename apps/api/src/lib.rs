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
    http::{
        HeaderValue, StatusCode,
        header::{CACHE_CONTROL, CONTENT_SECURITY_POLICY},
    },
    routing::any,
};
use tower_http::{
    services::{ServeDir, ServeFile},
    set_header::{SetResponseHeader, SetResponseHeaderLayer},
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
///
/// The build puts it in `index.html` too, because a browser may keep that page without its headers.
const POLICY: &str = include_str!("../../web/content-security-policy.txt");

/// The built web app. Its router knows the pages, so any other path gets `index.html`.
/// Unknown API paths and assets from an older build stay 404.
fn web() -> Router {
    const DIST: &str = "apps/web/dist";
    let index = ServeFile::new(format!("{DIST}/index.html"));
    Router::new()
        .route("/auth/{*path}", any(|| async { StatusCode::NOT_FOUND }))
        .route("/sync/{*path}", any(|| async { StatusCode::NOT_FOUND }))
        .nest_service("/assets", ServeDir::new(format!("{DIST}/assets")))
        .nest_service("/engines", ServeDir::new(format!("{DIST}/engines")))
        // Their names stay the same in every build. Cloudflare would keep an old `sw.js` for hours,
        // and browsers that have it would stay on the old app.
        .fallback_service(SetResponseHeader::overriding(
            ServeDir::new(DIST).fallback(index),
            CACHE_CONTROL,
            HeaderValue::from_static("no-cache"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            CONTENT_SECURITY_POLICY,
            // Only a header can say this part.
            HeaderValue::try_from(format!("{}; frame-ancestors 'self'", POLICY.trim()))
                .expect("the policy is plain text"),
        ))
}
