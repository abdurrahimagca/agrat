use super::Session;
use crate::Tx;
use crate::{contract::SessionInfo, crypto};
use sqlx::PgPool;
use uuid::Uuid;

pub async fn find(db: &PgPool, token: &str) -> sqlx::Result<Option<Session>> {
    let session: Option<Session> = sqlx::query_file_as!(
        Session,
        "src/session/repository/sql/find.sql",
        crypto::hash(token)
    )
    .fetch_optional(db)
    .await?;
    if let Some(session) = &session {
        sqlx::query_file!("src/session/repository/sql/touch.sql", session.id)
            .execute(db)
            .await?;
    }
    Ok(session)
}

/// Ends the device's previous session and returns the new ID, token and account key version.
pub async fn create(
    tx: &mut Tx,
    user_id: Uuid,
    device_id: Uuid,
) -> sqlx::Result<(Uuid, String, i32)> {
    sqlx::query_file!(
        "src/session/repository/sql/delete_old.sql",
        user_id,
        device_id
    )
    .execute(&mut **tx)
    .await?;
    let (id, token) = (Uuid::new_v4(), crypto::new_token());
    let row = sqlx::query_file!(
        "src/session/repository/sql/create.sql",
        id,
        crypto::hash(&token),
        user_id,
        device_id
    )
    .fetch_one(&mut **tx)
    .await?;
    Ok((id, token, row.version))
}

pub async fn list(db: &PgPool, current: &Session) -> sqlx::Result<Vec<SessionInfo>> {
    sqlx::query_file_as!(
        SessionInfo,
        "src/session/repository/sql/list.sql",
        current.user_id,
        current.id
    )
    .fetch_all(db)
    .await
}

pub async fn end(db: &PgPool, id: Uuid) -> sqlx::Result<()> {
    sqlx::query_file!("src/session/repository/sql/end.sql", id)
        .execute(db)
        .await?;
    Ok(())
}
