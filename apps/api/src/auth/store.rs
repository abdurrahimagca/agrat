//! Every query on invites, users and enrollments. Sessions have their own module.
//!
//! Lock the user or invite before touching its enrollment. The same order
//! everywhere prevents deadlocks.
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use super::crypto;

pub type Tx = Transaction<'static, Postgres>;

#[derive(sqlx::FromRow)]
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

/// Who an enrollment is for.
pub enum Owner {
    /// A new account.
    Invite(Vec<u8>),
    /// A recovery of an existing one.
    User(Uuid),
}

pub struct PendingEnrollment {
    pub owner: Owner,
    pub username: String,
    pub totp_secret: Vec<u8>,
}

pub async fn add_invite(db: &PgPool, code: &str) -> sqlx::Result<()> {
    sqlx::query("INSERT INTO agrat.invites (code_hash) VALUES ($1)")
        .bind(crypto::hash(code))
        .execute(db)
        .await?;
    Ok(())
}

/// Returns false if the invite is wrong, used or expired.
pub async fn lock_invite(tx: &mut Tx, invite_hash: &[u8]) -> sqlx::Result<bool> {
    let invite = sqlx::query(
        "SELECT 1 FROM agrat.invites WHERE code_hash = $1 AND expires_at > now() FOR UPDATE",
    )
    .bind(invite_hash)
    .fetch_optional(&mut **tx)
    .await?;
    Ok(invite.is_some())
}

/// Returns false if the invite is used or expired.
pub async fn use_invite(tx: &mut Tx, invite_hash: &[u8]) -> sqlx::Result<bool> {
    let deleted =
        sqlx::query("DELETE FROM agrat.invites WHERE code_hash = $1 AND expires_at > now()")
            .bind(invite_hash)
            .execute(&mut **tx)
            .await?;
    Ok(deleted.rows_affected() > 0)
}

pub async fn username_taken(tx: &mut Tx, username: &str) -> sqlx::Result<bool> {
    sqlx::query_scalar("SELECT EXISTS (SELECT FROM agrat.users WHERE username = $1)")
        .bind(username)
        .fetch_one(&mut **tx)
        .await
}

/// The row lock makes parallel tries count one by one.
pub async fn lock_user(tx: &mut Tx, username: &str) -> sqlx::Result<Option<User>> {
    sqlx::query_as(
        "SELECT id, password_verifier, recovery_verifier, kit_verifier, totp_secret,
             last_totp_step, failed_logins, failed_recoveries,
             CASE WHEN locked_until > now()
                 THEN ceil(extract(epoch FROM locked_until - now()))::bigint END AS login_wait,
             CASE WHEN recovery_locked_until > now()
                 THEN ceil(extract(epoch FROM recovery_locked_until - now()))::bigint
                 END AS recovery_wait
         FROM agrat.users WHERE username = $1 FOR UPDATE",
    )
    .bind(username)
    .fetch_optional(&mut **tx)
    .await
}

/// Returns false if the username is taken.
pub async fn create_user(
    tx: &mut Tx,
    id: Uuid,
    username: &str,
    credentials: &Credentials,
) -> sqlx::Result<bool> {
    let inserted = sqlx::query(
        "INSERT INTO agrat.users
             (id, username, password_verifier, recovery_verifier, kit_verifier,
              totp_secret, last_totp_step)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (username) DO NOTHING",
    )
    .bind(id)
    .bind(username)
    .bind(&credentials.password_verifier)
    .bind(&credentials.recovery_verifier)
    .bind(&credentials.kit_verifier)
    .bind(&credentials.totp_secret)
    .bind(credentials.totp_step)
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
    let updated = sqlx::query(
        "UPDATE agrat.users
         SET password_verifier = $2, recovery_verifier = $3, kit_verifier = $4,
             totp_secret = $5, last_totp_step = $6,
             failed_logins = 0, locked_until = NULL,
             failed_recoveries = 0, recovery_locked_until = NULL
         WHERE id = $1 AND kit_verifier IS DISTINCT FROM $4",
    )
    .bind(id)
    .bind(&credentials.password_verifier)
    .bind(&credentials.recovery_verifier)
    .bind(&credentials.kit_verifier)
    .bind(&credentials.totp_secret)
    .bind(credentials.totp_step)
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
    let updated = sqlx::query(
        "UPDATE agrat.users
         SET kit_verifier = $2, recovery_verifier = $3,
             failed_recoveries = 0, recovery_locked_until = NULL
         WHERE id = $1 AND kit_verifier IS DISTINCT FROM $2",
    )
    .bind(id)
    .bind(kit_verifier)
    .bind(recovery_verifier)
    .execute(&mut **tx)
    .await?;
    Ok(updated.rows_affected() > 0)
}

pub async fn record_code(tx: &mut Tx, id: Uuid, totp_step: i64) -> sqlx::Result<()> {
    sqlx::query("UPDATE agrat.users SET last_totp_step = $2 WHERE id = $1")
        .bind(id)
        .bind(totp_step)
        .execute(&mut **tx)
        .await?;
    Ok(())
}

pub async fn clear_failed_logins(tx: &mut Tx, id: Uuid) -> sqlx::Result<()> {
    sqlx::query("UPDATE agrat.users SET failed_logins = 0, locked_until = NULL WHERE id = $1")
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
        "UPDATE agrat.users
         SET failed_logins = failed_logins + 1, locked_until = now() + make_interval(mins => $2)
         WHERE id = $1",
    )
    .bind(id)
    .bind(lock_minutes)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn record_recovery(tx: &mut Tx, id: Uuid) -> sqlx::Result<()> {
    sqlx::query(
        "UPDATE agrat.users SET failed_recoveries = 0, recovery_locked_until = NULL
         WHERE id = $1",
    )
    .bind(id)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn record_failed_recovery(
    tx: &mut Tx,
    id: Uuid,
    lock_minutes: Option<i32>,
) -> sqlx::Result<()> {
    sqlx::query(
        "UPDATE agrat.users
         SET failed_recoveries = failed_recoveries + 1,
             recovery_locked_until = now() + make_interval(mins => $2)
         WHERE id = $1",
    )
    .bind(id)
    .bind(lock_minutes)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Replaces any unfinished enrollment of the same owner.
pub async fn add_enrollment(
    tx: &mut Tx,
    token: &str,
    enrollment: &PendingEnrollment,
) -> sqlx::Result<()> {
    let (invite_hash, user_id) = match &enrollment.owner {
        Owner::Invite(hash) => (Some(hash), None),
        Owner::User(id) => (None, Some(id)),
    };
    sqlx::query("DELETE FROM agrat.enrollments WHERE invite_hash = $1 OR user_id = $2")
        .bind(invite_hash)
        .bind(user_id)
        .execute(&mut **tx)
        .await?;
    sqlx::query(
        "INSERT INTO agrat.enrollments (token_hash, invite_hash, user_id, username, totp_secret)
         VALUES ($1, $2, $3, $4, $5)",
    )
    .bind(crypto::hash(token))
    .bind(invite_hash)
    .bind(user_id)
    .bind(&enrollment.username)
    .bind(&enrollment.totp_secret)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Removes the enrollment, so it works once. Rolling back keeps it.
pub async fn take_enrollment(tx: &mut Tx, token: &str) -> sqlx::Result<Option<PendingEnrollment>> {
    let token_hash = crypto::hash(token);
    for lock_owner in [
        "SELECT 1 FROM agrat.users WHERE id =
             (SELECT user_id FROM agrat.enrollments WHERE token_hash = $1) FOR UPDATE",
        "SELECT 1 FROM agrat.invites WHERE code_hash =
             (SELECT invite_hash FROM agrat.enrollments WHERE token_hash = $1) FOR UPDATE",
    ] {
        sqlx::query(lock_owner)
            .bind(&token_hash)
            .execute(&mut **tx)
            .await?;
    }
    let row: Option<EnrollmentRow> = sqlx::query_as(
        "DELETE FROM agrat.enrollments WHERE token_hash = $1 AND expires_at > now()
         RETURNING invite_hash, user_id, username, totp_secret",
    )
    .bind(&token_hash)
    .fetch_optional(&mut **tx)
    .await?;
    Ok(row.and_then(EnrollmentRow::into_pending))
}

/// The table allows exactly one of `invite_hash` and `user_id`.
#[derive(sqlx::FromRow)]
struct EnrollmentRow {
    invite_hash: Option<Vec<u8>>,
    user_id: Option<Uuid>,
    username: String,
    totp_secret: Vec<u8>,
}

impl EnrollmentRow {
    fn into_pending(self) -> Option<PendingEnrollment> {
        let owner = match (self.user_id, self.invite_hash) {
            (Some(id), _) => Owner::User(id),
            (None, hash) => Owner::Invite(hash?),
        };
        Some(PendingEnrollment {
            owner,
            username: self.username,
            totp_secret: self.totp_secret,
        })
    }
}

pub async fn cancel_recovery(tx: &mut Tx, user_id: Uuid) -> sqlx::Result<()> {
    sqlx::query("DELETE FROM agrat.enrollments WHERE user_id = $1")
        .bind(user_id)
        .execute(&mut **tx)
        .await?;
    Ok(())
}
