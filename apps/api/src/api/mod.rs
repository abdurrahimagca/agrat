mod error;

use crate::{
    enrollment::finish_enrollment,
    recovery::{rotate_recovery, start_recovery},
    session::{current_session, end_session, list_sessions, logout},
    signin::login,
    signup::start_signup,
    state::AppState,
};
use axum::http::{HeaderValue, header::CACHE_CONTROL};
use tower_http::set_header::SetResponseHeaderLayer;

pub(crate) fn router() -> axum::Router<AppState> {
    include!(concat!(env!("OUT_DIR"), "/auth_routes.rs")).layer(SetResponseHeaderLayer::overriding(
        CACHE_CONTROL,
        HeaderValue::from_static("no-store"),
    ))
}
