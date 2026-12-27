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
    sqlx::query_file_scalar!("src/auth/repository/sql/users/username_taken.sql", username)
        .fetch_one(&mut **tx)
        .await
}

/// The row lock makes parallel tries count one by one.
pub async fn lock(tx: &mut Tx, username: &str) -> sqlx::Result<Option<User>> {
    sqlx::query_file_as!(User, "src/auth/repository/sql/users/lock.sql", username)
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
    let inserted = sqlx::query_file!(
        "src/auth/repository/sql/users/create.sql",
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
        "src/auth/repository/sql/users/replace_credentials.sql",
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
    let updated = sqlx::query_file!(
        "src/auth/repository/sql/users/replace_kit.sql",
        id,
        kit_verifier,
        recovery_verifier
    )
    .execute(&mut **tx)
    .await?;
    Ok(updated.rows_affected() > 0)
}

pub async fn record_code(tx: &mut Tx, id: Uuid, totp_step: i64) -> sqlx::Result<()> {
    sqlx::query_file!(
        "src/auth/repository/sql/users/record_code.sql",
        id,
        totp_step
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn clear_failed_logins(tx: &mut Tx, id: Uuid) -> sqlx::Result<()> {
    sqlx::query_file!("src/auth/repository/sql/users/clear_failed_logins.sql", id)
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
        "src/auth/repository/sql/users/record_failed_login.sql",
        id,
        lock_minutes
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn record_recovery(tx: &mut Tx, id: Uuid) -> sqlx::Result<()> {
    sqlx::query_file!("src/auth/repository/sql/users/record_recovery.sql", id)
        .execute(&mut **tx)
        .await?;
    Ok(())
}

pub async fn record_failed_recovery(
    tx: &mut Tx,
    id: Uuid,
    lock_minutes: Option<i32>,
) -> sqlx::Result<()> {
    sqlx::query_file!(
        "src/auth/repository/sql/users/record_failed_recovery.sql",
        id,
        lock_minutes
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}
