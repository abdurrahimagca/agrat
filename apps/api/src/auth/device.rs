//! Devices that signed in before. A token proves only that. It never replaces
//! the password or authenticator code.
use sqlx::PgPool;
use uuid::Uuid;

use super::{crypto, store::Tx};

pub struct Device {
    pub id: Uuid,
    pub token: String,
}

#[derive(sqlx::FromRow)]
pub struct Tries {
    pub failed_logins: i32,
    /// Seconds until the next try is allowed, or `None` if it's allowed now.
    pub login_wait: Option<i64>,
}

pub async fn find(db: &PgPool, token: String) -> sqlx::Result<Option<Device>> {
    let id: Option<Uuid> = sqlx::query_scalar(
        "SELECT id FROM agrat.devices
         WHERE token_hash = $1 AND last_login_at > now() - interval '400 days'",
    )
    .bind(crypto::hash(&token))
    .fetch_optional(db)
    .await?;
    Ok(id.map(|id| Device { id, token }))
}

/// Returns `None` if the device belongs to another user or was forgotten. The row
/// lock keeps a login from finishing on a device that is being forgotten.
pub async fn lock(tx: &mut Tx, user_id: Uuid, id: Uuid) -> sqlx::Result<Option<Tries>> {
    sqlx::query_as(
        "SELECT failed_logins, CASE WHEN locked_until > now()
             THEN ceil(extract(epoch FROM locked_until - now()))::bigint END AS login_wait
         FROM agrat.devices WHERE id = $1 AND user_id = $2 FOR UPDATE",
    )
    .bind(id)
    .bind(user_id)
    .fetch_optional(&mut **tx)
    .await
}

pub async fn create(tx: &mut Tx, user_id: Uuid) -> sqlx::Result<Device> {
    sqlx::query(
        "DELETE FROM agrat.devices
         WHERE user_id = $1 AND last_login_at <= now() - interval '400 days'",
    )
    .bind(user_id)
    .execute(&mut **tx)
    .await?;
    let device = Device {
        id: Uuid::new_v4(),
        token: crypto::new_token(),
    };
    sqlx::query("INSERT INTO agrat.devices (id, token_hash, user_id) VALUES ($1, $2, $3)")
        .bind(device.id)
        .bind(crypto::hash(&device.token))
        .bind(user_id)
        .execute(&mut **tx)
        .await?;
    Ok(device)
}

pub async fn record_login(tx: &mut Tx, id: Uuid) -> sqlx::Result<()> {
    sqlx::query(
        "UPDATE agrat.devices SET failed_logins = 0, locked_until = NULL, last_login_at = now()
         WHERE id = $1",
    )
    .bind(id)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn record_failed_login(
    tx: &mut Tx,
    id: Uuid,
    lock_minutes: Option<i32>,
) -> sqlx::Result<()> {
    sqlx::query(
        "UPDATE agrat.devices
         SET failed_logins = failed_logins + 1, locked_until = now() + make_interval(mins => $2)
         WHERE id = $1",
    )
    .bind(id)
    .bind(lock_minutes)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Forgets the device behind a session, which also ends its sessions. Returns
/// false if the user has no such session.
pub async fn forget(db: &PgPool, user_id: Uuid, session_id: Uuid) -> sqlx::Result<bool> {
    let deleted = sqlx::query(
        "DELETE FROM agrat.devices WHERE user_id = $1 AND id =
             (SELECT device_id FROM agrat.sessions WHERE id = $2)",
    )
    .bind(user_id)
    .bind(session_id)
    .execute(db)
    .await?;
    Ok(deleted.rows_affected() > 0)
}

/// Forgets every device, which also ends every session.
pub async fn forget_all(tx: &mut Tx, user_id: Uuid) -> sqlx::Result<()> {
    sqlx::query("DELETE FROM agrat.devices WHERE user_id = $1")
        .bind(user_id)
        .execute(&mut **tx)
        .await?;
    Ok(())
}
