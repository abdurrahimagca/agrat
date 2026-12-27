use super::{AuthError, Session, cookie};
use crate::contract::{Client, CurrentSession, SessionInfo, SignedIn};
use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode, header::SET_COOKIE},
};
use sqlx::PgPool;
use uuid::Uuid;

pub(crate) fn device_token(headers: &HeaderMap) -> Option<String> {
    cookie::read(headers, cookie::DEVICE).map(str::to_owned)
}

pub(crate) async fn logout(
    session: Session,
    State(db): State<PgPool>,
) -> Result<(StatusCode, HeaderMap), AuthError> {
    super::sign_out(&db, &session).await?;
    let headers = HeaderMap::from_iter([(SET_COOKIE, cookie::expire(cookie::SESSION))]);
    Ok((StatusCode::NO_CONTENT, headers))
}

/// Who is signed in
pub(crate) async fn current_session(session: Session) -> Json<CurrentSession> {
    Json(CurrentSession {
        user_id: session.user_id,
        username: session.username,
        account_key_version: session.account_key_version,
        session_id: session.id,
    })
}

/// Every signed-in device
pub(crate) async fn list_sessions(
    session: Session,
    State(db): State<PgPool>,
) -> Result<Json<Vec<SessionInfo>>, AuthError> {
    Ok(Json(super::list(&db, &session).await?))
}

/// Sign out another device and forget it
pub(crate) async fn end_session(
    session: Session,
    State(db): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AuthError> {
    super::revoke(&db, &session, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// For when the account is gone, so this browser isn't remembered either.
pub(crate) fn expired_cookies() -> HeaderMap {
    let mut headers = HeaderMap::new();
    headers.append(SET_COOKIE, cookie::expire(cookie::SESSION));
    headers.append(SET_COOKIE, cookie::expire(cookie::DEVICE));
    headers
}

pub(crate) fn signed_in(signed: super::SignIn, client: Client) -> (HeaderMap, Json<SignedIn>) {
    let super::SignIn {
        username,
        session_id,
        token,
        device_token,
        locked_account_key,
        account_key_version,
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
        locked_account_key,
        account_key_version,
        token: native.then_some(token),
        device_token: native.then_some(device_token),
    };
    (headers, Json(signed_in))
}
