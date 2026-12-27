use crate::Tx;
use crate::crypto;
use sqlx::PgPool;

pub async fn create(db: &PgPool, code: &str) -> sqlx::Result<()> {
    sqlx::query_file!("src/invite/repository/sql/create.sql", crypto::hash(code))
        .execute(db)
        .await?;
    Ok(())
}

/// Returns false if the invite is wrong, used or expired.
pub async fn lock(tx: &mut Tx, invite_hash: &[u8]) -> sqlx::Result<bool> {
    let invite = sqlx::query_file!("src/invite/repository/sql/lock.sql", invite_hash)
        .fetch_optional(&mut **tx)
        .await?;
    Ok(invite.is_some())
}

/// Returns false if the invite is used or expired.
pub async fn consume(tx: &mut Tx, invite_hash: &[u8]) -> sqlx::Result<bool> {
    let deleted = sqlx::query_file!("src/invite/repository/sql/consume.sql", invite_hash)
        .execute(&mut **tx)
        .await?;
    Ok(deleted.rows_affected() > 0)
}
