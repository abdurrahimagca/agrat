//! Checks a password and authenticator code, and slows down guessing.
use sqlx::PgPool;
use uuid::Uuid;

use super::{
    crypto::{self, AuthKeys, LoginKey, Purpose},
    device,
    store::{self, Tx},
};
use crate::error::ApiError;

/// Wrong tries before a lock starts. Each further one doubles the wait, from one
/// minute up to an hour.
const FREE_TRIES: i32 = 5;

pub struct Authenticated {
    pub tx: Tx,
    pub user_id: Uuid,
    /// The device passed in, if it really is one of this user's.
    pub device_id: Option<Uuid>,
}

/// Wrong tries from a known device count on that device, and all others on the
/// account. Neither lock affects the other, so strangers can't lock out the owner.
///
/// The user stays locked until the returned transaction ends.
pub async fn authenticate(
    db: &PgPool,
    keys: &AuthKeys,
    username: &str,
    password_key: &LoginKey,
    totp_code: &str,
    device_id: Option<Uuid>,
) -> Result<Authenticated, ApiError> {
    let mut tx = db.begin().await?;
    let user = store::lock_user(&mut tx, username)
        .await?
        .ok_or(ApiError::Unauthorized)?;
    let device = match device_id {
        Some(id) => device::lock(&mut tx, user.id, id)
            .await?
            .map(|tries| (id, tries)),
        None => None,
    };
    let (device_id, failed, wait) = match device {
        Some((id, tries)) => (Some(id), tries.failed_logins, tries.login_wait),
        None => (None, user.failed_logins, user.login_wait),
    };
    if let Some(retry_after_seconds) = wait {
        return Err(ApiError::TooManyAttempts {
            retry_after_seconds,
        });
    }

    let password_ok = keys.verify(
        Purpose::Password,
        username,
        password_key,
        &user.password_verifier,
    );
    let secret = keys
        .open_totp(username, &user.totp_secret)
        .ok_or(ApiError::Internal)?;
    let unused_step = crypto::totp_step(&secret, totp_code)
        .filter(|step| password_ok && *step > user.last_totp_step);

    let Some(step) = unused_step else {
        let lock = lock_minutes(failed + 1);
        match device_id {
            Some(id) => device::record_failed_login(&mut tx, id, lock).await?,
            None => store::record_failed_login(&mut tx, user.id, lock).await?,
        }
        tx.commit().await?;
        return Err(ApiError::Unauthorized);
    };
    store::record_code(&mut tx, user.id, step).await?;
    match device_id {
        Some(id) => device::record_login(&mut tx, id).await?,
        None => store::clear_failed_logins(&mut tx, user.id).await?,
    }
    Ok(Authenticated {
        tx,
        user_id: user.id,
        device_id,
    })
}

pub fn lock_minutes(failed: i32) -> Option<i32> {
    let doublings = (failed - FREE_TRIES).min(6);
    (doublings >= 0).then(|| (1 << doublings).min(60))
}

#[cfg(test)]
mod tests {
    use super::lock_minutes;

    #[test]
    fn waits_double_up_to_an_hour() {
        let waits: Vec<_> = (4..=12).map(lock_minutes).collect();
        let expected = [0, 1, 2, 4, 8, 16, 32, 60, 60].map(|m| (m > 0).then_some(m));
        assert_eq!(waits, expected);
    }
}
