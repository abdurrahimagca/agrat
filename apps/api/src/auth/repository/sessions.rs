use super::Tx;
use crate::auth::{contract::SessionInfo, crypto, model::Session};
use sqlx::PgPool;
use uuid::Uuid;

pub async fn find(db: &PgPool, token: &str) -> sqlx::Result<Option<Session>> {
    let session: Option<Session> = sqlx::query_file_as!(
        Session,
        "src/auth/repository/sql/sessions/find.sql",
        crypto::hash(token)
    )
    .fetch_optional(db)
    .await?;
    if let Some(session) = &session {
        sqlx::query_file!("src/auth/repository/sql/sessions/touch.sql", session.id)
            .execute(db)
            .await?;
    }
    Ok(session)
}

/// Returns the session ID and its token.
pub async fn create(tx: &mut Tx, user_id: Uuid, device_id: Uuid) -> sqlx::Result<(Uuid, String)> {
    sqlx::query_file!(
        "src/auth/repository/sql/sessions/delete_expired.sql",
        user_id
    )
    .execute(&mut **tx)
    .await?;
    let (id, token) = (Uuid::new_v4(), crypto::new_token());
    sqlx::query_file!(
        "src/auth/repository/sql/sessions/create.sql",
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
        "src/auth/repository/sql/sessions/list.sql",
        current.user_id,
        current.id
    )
    .fetch_all(db)
    .await
}

pub async fn end(db: &PgPool, id: Uuid) -> sqlx::Result<()> {
    sqlx::query_file!("src/auth/repository/sql/sessions/end.sql", id)
        .execute(db)
        .await?;
    Ok(())
}
