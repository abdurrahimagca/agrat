use crate::{Tx, device::Tries};

/// The row lock makes parallel tries count one by one, also for names without an
/// account. Lock the user first, if there is one.
pub async fn lock(tx: &mut Tx, name_hash: &[u8]) -> sqlx::Result<Tries> {
    sqlx::query_file_as!(Tries, "src/attempts/repository/sql/lock.sql", name_hash)
        .fetch_one(&mut **tx)
        .await
}

pub async fn record_failed(
    tx: &mut Tx,
    name_hash: &[u8],
    lock_minutes: Option<i32>,
) -> sqlx::Result<()> {
    sqlx::query_file!(
        "src/attempts/repository/sql/record_failed.sql",
        name_hash,
        lock_minutes
    )
    .execute(&mut **tx)
    .await?;
    // Afterwards, so this name is no longer among the old ones.
    sqlx::query_file!("src/attempts/repository/sql/delete_expired.sql")
        .execute(&mut **tx)
        .await?;
    Ok(())
}

pub async fn clear(tx: &mut Tx, name_hash: &[u8]) -> sqlx::Result<()> {
    sqlx::query_file!("src/attempts/repository/sql/clear.sql", name_hash)
        .execute(&mut **tx)
        .await?;
    Ok(())
}
