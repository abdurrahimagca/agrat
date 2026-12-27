use super::Tx;
use uuid::Uuid;

pub struct User {
    pub id: Uuid,
    pub password_verifier: Vec<u8>,
    pub recovery_verifier: Vec<u8>,
    /// Missing on accounts from before kits, until the owner rotates.
    pub kit_verifier: Option<Vec<u8>>,
    pub totp_secret: Vec<u8>,
    pub last_totp_step: i64,
    pub failed_logins: i32,
    pub failed_recoveries: i32,
    /// Seconds until the next try is allowed, or `None` if it's allowed now.
    pub login_wait: Option<i64>,
    pub recovery_wait: Option<i64>,
}

/// What an enrollment sets on an account.
pub struct Credentials {
    pub password_verifier: Vec<u8>,
    pub recovery_verifier: Vec<u8>,
    pub kit_verifier: Vec<u8>,
    pub totp_secret: Vec<u8>,
    pub totp_step: i64,
}

pub async fn username_taken(tx: &mut Tx, username: &str) -> sqlx::Result<bool> {
    sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT FROM agrat.users WHERE username = $1) AS "taken!""#,
        username
    )
    .fetch_one(&mut **tx)
    .await
}

/// The row lock makes parallel tries count one by one.
pub async fn lock(tx: &mut Tx, username: &str) -> sqlx::Result<Option<User>> {
    sqlx::query_file_as!(User, "src/auth/repository/sql/lock_user.sql", username)
        .fetch_optional(&mut **tx)
        .await
}

/// Returns false if the username is taken.
pub async fn create(
    tx: &mut Tx,
    id: Uuid,
    username: &str,
    credentials: &Credentials,
) -> sqlx::Result<bool> {
    let inserted = sqlx::query!(
        "INSERT INTO agrat.users
             (id, username, password_verifier, recovery_verifier, kit_verifier,
              totp_secret, last_totp_step)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (username) DO NOTHING",
        id,
        username,
        &credentials.password_verifier,
        &credentials.recovery_verifier,
        &credentials.kit_verifier,
        &credentials.totp_secret,
        credentials.totp_step
    )
    .execute(&mut **tx)
    .await?;
    Ok(inserted.rows_affected() > 0)
}

/// Also lifts any lock. Returns false if the recovery kit is the old one.
pub async fn replace_credentials(
    tx: &mut Tx,
    id: Uuid,
    credentials: &Credentials,
) -> sqlx::Result<bool> {
    let updated = sqlx::query_file!(
        "src/auth/repository/sql/replace_credentials.sql",
        id,
        &credentials.password_verifier,
        &credentials.recovery_verifier,
        &credentials.kit_verifier,
        &credentials.totp_secret,
        credentials.totp_step
    )
    .execute(&mut **tx)
    .await?;
    Ok(updated.rows_affected() > 0)
}

/// Returns false if the recovery kit is the old one.
pub async fn replace_kit(
    tx: &mut Tx,
    id: Uuid,
    kit_verifier: &[u8],
    recovery_verifier: &[u8],
) -> sqlx::Result<bool> {
    let updated = sqlx::query!(
        "UPDATE agrat.users
         SET kit_verifier = $2, recovery_verifier = $3,
             failed_recoveries = 0, recovery_locked_until = NULL
         WHERE id = $1 AND kit_verifier IS DISTINCT FROM $2",
        id,
        kit_verifier,
        recovery_verifier
    )
    .execute(&mut **tx)
    .await?;
    Ok(updated.rows_affected() > 0)
}

pub async fn record_code(tx: &mut Tx, id: Uuid, totp_step: i64) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE agrat.users SET last_totp_step = $2 WHERE id = $1",
        id,
        totp_step
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn clear_failed_logins(tx: &mut Tx, id: Uuid) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE agrat.users SET failed_logins = 0, locked_until = NULL WHERE id = $1",
        id
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn record_failed_login(
    tx: &mut Tx,
    id: Uuid,
    lock_minutes: Option<i32>,
) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE agrat.users
         SET failed_logins = failed_logins + 1, locked_until = now() + make_interval(mins => $2)
         WHERE id = $1",
        id,
        lock_minutes
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn record_recovery(tx: &mut Tx, id: Uuid) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE agrat.users SET failed_recoveries = 0, recovery_locked_until = NULL
         WHERE id = $1",
        id
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn record_failed_recovery(
    tx: &mut Tx,
    id: Uuid,
    lock_minutes: Option<i32>,
) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE agrat.users
         SET failed_recoveries = failed_recoveries + 1,
             recovery_locked_until = now() + make_interval(mins => $2)
         WHERE id = $1",
        id,
        lock_minutes
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}
