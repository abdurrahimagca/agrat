use super::Tx;
use crate::auth::{contract::SessionInfo, crypto, model::Session};
use sqlx::PgPool;
use uuid::Uuid;

pub async fn find(db: &PgPool, token: &str) -> sqlx::Result<Option<Session>> {
    let session: Option<Session> = sqlx::query_as!(
        Session,
        "SELECT s.id, s.user_id, u.username, s.device_id
         FROM agrat.sessions s JOIN agrat.users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.last_used_at > now() - interval '90 days'",
        crypto::hash(token)
    )
    .fetch_optional(db)
    .await?;
    if let Some(session) = &session {
        sqlx::query!(
            "UPDATE agrat.sessions SET last_used_at = now()
             WHERE id = $1 AND last_used_at < now() - interval '1 day'",
            session.id
        )
        .execute(db)
        .await?;
    }
    Ok(session)
}

/// Returns the session ID and its token.
pub async fn create(tx: &mut Tx, user_id: Uuid, device_id: Uuid) -> sqlx::Result<(Uuid, String)> {
    sqlx::query!(
        "DELETE FROM agrat.sessions
         WHERE user_id = $1 AND last_used_at <= now() - interval '90 days'",
        user_id
    )
    .execute(&mut **tx)
    .await?;
    let (id, token) = (Uuid::new_v4(), crypto::new_token());
    sqlx::query!(
        "INSERT INTO agrat.sessions (id, token_hash, user_id, device_id) VALUES ($1, $2, $3, $4)",
        id,
        crypto::hash(&token),
        user_id,
        device_id
    )
    .execute(&mut **tx)
    .await?;
    Ok((id, token))
}

pub async fn list(db: &PgPool, current: &Session) -> sqlx::Result<Vec<SessionInfo>> {
    sqlx::query_file_as!(
        SessionInfo,
        "src/auth/repository/sql/list_sessions.sql",
        current.user_id,
        current.id
    )
    .fetch_all(db)
    .await
}

pub async fn end(db: &PgPool, id: Uuid) -> sqlx::Result<()> {
    sqlx::query!("DELETE FROM agrat.sessions WHERE id = $1", id)
        .execute(db)
        .await?;
    Ok(())
}
