mod cookie;
mod error;
mod session;

use super::{contract::*, crypto::AuthKeys, error::AuthError, model::Session, service};
use crate::state::AppState;
use axum::{
    Json,
    extract::{Path, State},
    http::{
        HeaderMap, HeaderValue, StatusCode,
        header::{CACHE_CONTROL, SET_COOKIE},
    },
};
use sqlx::PgPool;
use tower_http::set_header::SetResponseHeaderLayer;
use uuid::Uuid;

pub(crate) fn router() -> axum::Router<AppState> {
    include!(concat!(env!("OUT_DIR"), "/auth_routes.rs")).layer(SetResponseHeaderLayer::overriding(
        CACHE_CONTROL,
        HeaderValue::from_static("no-store"),
    ))
}

async fn start_signup(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<SignupRequest>,
) -> Result<Json<Enrollment>, AuthError> {
    Ok(Json(
        service::enrollment::signup(&db, &keys, request).await?,
    ))
}

async fn start_recovery(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<RecoveryRequest>,
) -> Result<Json<Enrollment>, AuthError> {
    Ok(Json(service::recovery::start(&db, &keys, request).await?))
}

async fn rotate_recovery(
    session: Session,
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<RotateRecoveryRequest>,
) -> Result<StatusCode, AuthError> {
    service::recovery::rotate(&db, &keys, &session, request).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn finish_enrollment(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<FinishEnrollmentRequest>,
) -> Result<(HeaderMap, Json<SignedIn>), AuthError> {
    let client = request.client;
    Ok(signed_in(
        service::enrollment::finish(&db, &keys, request).await?,
        client,
    ))
}

async fn login(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    headers: HeaderMap,
    Json(request): Json<LoginRequest>,
) -> Result<(HeaderMap, Json<SignedIn>), AuthError> {
    let client = request.client;
    let device = cookie::read(&headers, cookie::DEVICE).map(str::to_owned);
    Ok(signed_in(
        service::login::sign_in(&db, &keys, request, device).await?,
        client,
    ))
}

async fn logout(
    session: Session,
    State(db): State<PgPool>,
) -> Result<(StatusCode, HeaderMap), AuthError> {
    service::session::logout(&db, &session).await?;
    let headers = HeaderMap::from_iter([(SET_COOKIE, cookie::expire(cookie::SESSION))]);
    Ok((StatusCode::NO_CONTENT, headers))
}

/// Who is signed in
async fn current_session(session: Session) -> Json<CurrentSession> {
    Json(CurrentSession {
        username: session.username,
        session_id: session.id,
    })
}

/// Every signed-in device
async fn list_sessions(
    session: Session,
    State(db): State<PgPool>,
) -> Result<Json<Vec<SessionInfo>>, AuthError> {
    Ok(Json(service::session::list(&db, &session).await?))
}

/// Sign out another device and forget it
async fn end_session(
    session: Session,
    State(db): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AuthError> {
    service::session::revoke(&db, &session, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

fn signed_in(signed: service::session::SignIn, client: Client) -> (HeaderMap, Json<SignedIn>) {
    let service::session::SignIn {
        username,
        session_id,
        token,
        device_token,
    } = signed;
    let mut headers = HeaderMap::new();
    if client == Client::Web {
        headers.append(SET_COOKIE, cookie::set(cookie::SESSION, &token));
        headers.append(SET_COOKIE, cookie::set(cookie::DEVICE, &device_token));
    }
    let native = client == Client::Native;
    let signed_in = SignedIn {
        username,
        session_id,
        token: native.then_some(token),
        device_token: native.then_some(device_token),
    };
    (headers, Json(signed_in))
}
