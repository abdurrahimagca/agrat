use super::{AuthError, Session, cookie};
use crate::auth::contract::{Client, CurrentSession, SessionInfo, SignedIn};
use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode, header::SET_COOKIE},
};
use sqlx::PgPool;
use uuid::Uuid;

pub(in crate::auth) fn device_token(headers: &HeaderMap) -> Option<String> {
    cookie::read(headers, cookie::DEVICE).map(str::to_owned)
}

pub(in crate::auth) async fn logout(
    session: Session,
    State(db): State<PgPool>,
) -> Result<(StatusCode, HeaderMap), AuthError> {
    super::logout(&db, &session).await?;
    let headers = HeaderMap::from_iter([(SET_COOKIE, cookie::expire(cookie::SESSION))]);
    Ok((StatusCode::NO_CONTENT, headers))
}

/// Who is signed in
pub(in crate::auth) async fn current_session(session: Session) -> Json<CurrentSession> {
    Json(CurrentSession {
        username: session.username,
        session_id: session.id,
    })
}

/// Every signed-in device
pub(in crate::auth) async fn list_sessions(
    session: Session,
    State(db): State<PgPool>,
) -> Result<Json<Vec<SessionInfo>>, AuthError> {
    Ok(Json(super::list(&db, &session).await?))
}

/// Sign out another device and forget it
pub(in crate::auth) async fn end_session(
    session: Session,
    State(db): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AuthError> {
    super::revoke(&db, &session, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub(in crate::auth) fn signed_in(
    signed: super::SignIn,
    client: Client,
) -> (HeaderMap, Json<SignedIn>) {
    let super::SignIn {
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
