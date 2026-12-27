use super::Tx;
use crate::auth::crypto;
use sqlx::PgPool;

pub async fn create(db: &PgPool, code: &str) -> sqlx::Result<()> {
    sqlx::query!(
        "INSERT INTO agrat.invites (code_hash) VALUES ($1)",
        crypto::hash(code)
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Returns false if the invite is wrong, used or expired.
pub async fn lock(tx: &mut Tx, invite_hash: &[u8]) -> sqlx::Result<bool> {
    let invite = sqlx::query!(
        "SELECT code_hash FROM agrat.invites WHERE code_hash = $1 AND expires_at > now() FOR UPDATE",
        invite_hash,
    )
    .fetch_optional(&mut **tx)
    .await?;
    Ok(invite.is_some())
}

/// Returns false if the invite is used or expired.
pub async fn consume(tx: &mut Tx, invite_hash: &[u8]) -> sqlx::Result<bool> {
    let deleted = sqlx::query!(
        "DELETE FROM agrat.invites WHERE code_hash = $1 AND expires_at > now()",
        invite_hash
    )
    .execute(&mut **tx)
    .await?;
    Ok(deleted.rows_affected() > 0)
}
