mod error;

use crate::{
    account::{change_password, delete_account},
    enrollment::finish_enrollment,
    recovery::{rotate_recovery, start_recovery},
    session::{current_session, end_session, list_sessions, logout},
    signin::login,
    signup::start_signup,
    state::AppState,
    sync::{
        download_chunk, list_sync_files, progress_chunk, read_sync_file, upload_chunk,
        write_sync_file,
    },
};
use axum::{
    Router,
    http::{HeaderValue, header::CACHE_CONTROL},
    routing::{delete, get, post},
};
use tower_http::set_header::SetResponseHeaderLayer;

pub(crate) fn router() -> Router<AppState> {
    Router::new()
        .route("/sync/progress", post(progress_chunk))
        .route("/sync/upload", post(upload_chunk))
        .route("/sync/download", post(download_chunk))
        .route("/sync/list", post(list_sync_files))
        .route("/sync/read", post(read_sync_file))
        .route(
            "/sync/write",
            post(write_sync_file).layer(axum::extract::DefaultBodyLimit::max(6 * 1024 * 1024)),
        )
        .route("/auth/signup", post(start_signup))
        .route("/auth/enrollment", post(finish_enrollment))
        .route("/auth/login", post(login))
        .route("/auth/account/delete", post(delete_account))
        .route("/auth/password", post(change_password))
        .route("/auth/logout", post(logout))
        .route("/auth/recovery", post(start_recovery))
        .route("/auth/recovery/rotate", post(rotate_recovery))
        .route("/auth/session", get(current_session))
        .route("/auth/sessions", get(list_sessions))
        .route("/auth/sessions/{id}", delete(end_session))
        .layer(SetResponseHeaderLayer::overriding(
            CACHE_CONTROL,
            HeaderValue::from_static("no-store"),
        ))
}
