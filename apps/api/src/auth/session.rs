use axum::{
    extract::{FromRef, FromRequestParts},
    http::{HeaderMap, Method, header::AUTHORIZATION, request::Parts},
};
use sqlx::PgPool;
use uuid::Uuid;

use super::{cookie, crypto, store::Tx, types::SessionInfo};
use crate::error::ApiError;

/// The signed-in device. A handler that takes this argument requires a session.
///
/// Native apps send the token in the `Authorization` header. The web app gets it
/// in a cookie that scripts can't read.
#[derive(sqlx::FromRow)]
pub struct Session {
    pub id: Uuid,
    pub user_id: Uuid,
    pub username: String,
    pub device_id: Uuid,
}

impl<S> FromRequestParts<S> for Session
where
    PgPool: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, ApiError> {
        let token = token(&parts.method, &parts.headers).ok_or(ApiError::Unauthorized)?;
        find(&PgPool::from_ref(state), token)
            .await?
            .ok_or(ApiError::Unauthorized)
    }
}

fn token<'a>(method: &Method, headers: &'a HeaderMap) -> Option<&'a str> {
    if let Some(value) = headers.get(AUTHORIZATION) {
        return value.to_str().ok()?.strip_prefix("Bearer ");
    }
    // SameSite still lets sibling subdomains send the cookie, and uploaded HTML
    // files may run on one.
    let same_origin = headers
        .get("sec-fetch-site")
        .is_some_and(|site| site == "same-origin");
    if !method.is_safe() && !same_origin {
        return None;
    }
    cookie::read(headers, cookie::SESSION)
}

async fn find(db: &PgPool, token: &str) -> sqlx::Result<Option<Session>> {
    let session: Option<Session> = sqlx::query_as(
        "SELECT s.id, s.user_id, u.username, s.device_id
         FROM agrat.sessions s JOIN agrat.users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.last_used_at > now() - interval '90 days'",
    )
    .bind(crypto::hash(token))
    .fetch_optional(db)
    .await?;
    if let Some(session) = &session {
        sqlx::query(
            "UPDATE agrat.sessions SET last_used_at = now()
             WHERE id = $1 AND last_used_at < now() - interval '1 day'",
        )
        .bind(session.id)
        .execute(db)
        .await?;
    }
    Ok(session)
}

/// Returns the session ID and its token.
pub async fn create(tx: &mut Tx, user_id: Uuid, device_id: Uuid) -> sqlx::Result<(Uuid, String)> {
    sqlx::query(
        "DELETE FROM agrat.sessions
         WHERE user_id = $1 AND last_used_at <= now() - interval '90 days'",
    )
    .bind(user_id)
    .execute(&mut **tx)
    .await?;
    let (id, token) = (Uuid::new_v4(), crypto::new_token());
    sqlx::query(
        "INSERT INTO agrat.sessions (id, token_hash, user_id, device_id) VALUES ($1, $2, $3, $4)",
    )
    .bind(id)
    .bind(crypto::hash(&token))
    .bind(user_id)
    .bind(device_id)
    .execute(&mut **tx)
    .await?;
    Ok((id, token))
}

pub async fn list(db: &PgPool, current: &Session) -> sqlx::Result<Vec<SessionInfo>> {
    sqlx::query_as(
        "SELECT id, id = $2 AS current,
             extract(epoch FROM created_at)::bigint AS created_at,
             extract(epoch FROM last_used_at)::bigint AS last_used_at
         FROM agrat.sessions
         WHERE user_id = $1 AND last_used_at > now() - interval '90 days'
         ORDER BY agrat.sessions.created_at DESC",
    )
    .bind(current.user_id)
    .bind(current.id)
    .fetch_all(db)
    .await
}

/// The device stays known, unlike with `device::forget`.
pub async fn end(db: &PgPool, id: Uuid) -> sqlx::Result<()> {
    sqlx::query("DELETE FROM agrat.sessions WHERE id = $1")
        .bind(id)
        .execute(db)
        .await?;
    Ok(())
}
