//! Devices that signed in before. A token proves only that. It never replaces
//! the password or authenticator code.
use sqlx::PgPool;
use uuid::Uuid;

use super::Tx;
use crate::auth::crypto;

pub struct Device {
    pub id: Uuid,
    pub token: String,
}

pub struct Tries {
    pub failed_logins: i32,
    /// Seconds until the next try is allowed, or `None` if it's allowed now.
    pub login_wait: Option<i64>,
}

pub async fn find(db: &PgPool, token: String) -> sqlx::Result<Option<Device>> {
    let id: Option<Uuid> = sqlx::query_file_scalar!(
        "src/auth/repository/sql/devices/find.sql",
        crypto::hash(&token)
    )
    .fetch_optional(db)
    .await?;
    Ok(id.map(|id| Device { id, token }))
}

/// Returns `None` if the device belongs to another user or was forgotten. The row
/// lock keeps a login from finishing on a device that is being forgotten.
pub async fn lock(tx: &mut Tx, user_id: Uuid, id: Uuid) -> sqlx::Result<Option<Tries>> {
    sqlx::query_file_as!(
        Tries,
        "src/auth/repository/sql/devices/lock.sql",
        id,
        user_id
    )
    .fetch_optional(&mut **tx)
    .await
}

pub async fn create(tx: &mut Tx, user_id: Uuid) -> sqlx::Result<Device> {
    sqlx::query_file!(
        "src/auth/repository/sql/devices/delete_expired.sql",
        user_id
    )
    .execute(&mut **tx)
    .await?;
    let device = Device {
        id: Uuid::new_v4(),
        token: crypto::new_token(),
    };
    sqlx::query_file!(
        "src/auth/repository/sql/devices/create.sql",
        device.id,
        crypto::hash(&device.token),
        user_id
    )
    .execute(&mut **tx)
    .await?;
    Ok(device)
}

pub async fn record_login(tx: &mut Tx, id: Uuid) -> sqlx::Result<()> {
    sqlx::query_file!("src/auth/repository/sql/devices/record_login.sql", id)
        .execute(&mut **tx)
        .await?;
    Ok(())
}

pub async fn record_failed_login(
    tx: &mut Tx,
    id: Uuid,
    lock_minutes: Option<i32>,
) -> sqlx::Result<()> {
    sqlx::query_file!(
        "src/auth/repository/sql/devices/record_failed_login.sql",
        id,
        lock_minutes
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Forgets the device behind a session, which also ends its sessions. Returns
/// false if the user has no such session.
pub async fn forget(db: &PgPool, user_id: Uuid, session_id: Uuid) -> sqlx::Result<bool> {
    let deleted = sqlx::query_file!(
        "src/auth/repository/sql/devices/forget.sql",
        user_id,
        session_id
    )
    .execute(db)
    .await?;
    Ok(deleted.rows_affected() > 0)
}

/// Forgets every device, which also ends every session.
pub async fn forget_all(tx: &mut Tx, user_id: Uuid) -> sqlx::Result<()> {
    sqlx::query_file!("src/auth/repository/sql/devices/forget_all.sql", user_id)
        .execute(&mut **tx)
        .await?;
    Ok(())
}
