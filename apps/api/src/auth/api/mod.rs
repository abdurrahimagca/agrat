mod error;

use super::{
    enrollment::api::finish_enrollment,
    recovery::api::{rotate_recovery, start_recovery},
    session::api::{current_session, end_session, list_sessions, logout},
    signin::api::login,
    signup::api::start_signup,
};
use crate::state::AppState;
use axum::http::{HeaderValue, header::CACHE_CONTROL};
use tower_http::set_header::SetResponseHeaderLayer;

pub(crate) fn router() -> axum::Router<AppState> {
    include!(concat!(env!("OUT_DIR"), "/auth_routes.rs")).layer(SetResponseHeaderLayer::overriding(
        CACHE_CONTROL,
        HeaderValue::from_static("no-store"),
    ))
}
