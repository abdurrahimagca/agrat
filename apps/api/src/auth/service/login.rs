//! Checks a password and authenticator code, and slows down guessing.
use sqlx::PgPool;
use uuid::Uuid;

use crate::auth::{
    contract::LoginRequest,
    crypto::{self, AuthKeys, LoginKey, Purpose},
    error::AuthError,
    repository::{Tx, devices, users},
};

use super::{canonical, session};

pub async fn sign_in(
    db: &PgPool,
    keys: &AuthKeys,
    request: LoginRequest,
    known_device: Option<String>,
) -> Result<session::SignIn, AuthError> {
    let username = canonical(&request.username)?;
    let token = request.device_token.or(known_device);
    let known = match token {
        Some(token) => devices::find(db, token).await?,
        None => None,
    };
    let mut tx = db.begin().await?;
    let Some(Authenticated { user_id, device_id }) = authenticate(
        &mut tx,
        keys,
        &username,
        &request.password_key,
        &request.totp_code,
        known.as_ref().map(|device| device.id),
    )
    .await?
    else {
        tx.commit().await?;
        return Err(AuthError::Unauthorized);
    };
    let device = match known.filter(|_| device_id.is_some()) {
        Some(device) => device,
        None => devices::create(&mut tx, user_id).await?,
    };
    let signed = session::issue(&mut tx, user_id, username, device).await?;
    tx.commit().await?;
    Ok(signed)
}

/// Wrong tries before a lock starts. Each further one doubles the wait, from one
/// minute up to an hour.
const FREE_TRIES: i32 = 5;

pub(super) struct Authenticated {
    pub user_id: Uuid,
    /// The device passed in, if it really is one of this user's.
    pub device_id: Option<Uuid>,
}

/// Wrong tries from a known device count on that device, and all others on the
/// account. Neither lock affects the other, so strangers can't lock out the owner.
///
/// None means a failed attempt was recorded. The caller must commit it.
pub(super) async fn authenticate(
    tx: &mut Tx,
    keys: &AuthKeys,
    username: &str,
    password_key: &LoginKey,
    totp_code: &str,
    device_id: Option<Uuid>,
) -> Result<Option<Authenticated>, AuthError> {
    let user = users::lock(tx, username)
        .await?
        .ok_or(AuthError::Unauthorized)?;
    let device = match device_id {
        Some(id) => devices::lock(tx, user.id, id)
            .await?
            .map(|tries| (id, tries)),
        None => None,
    };
    let (device_id, failed, wait) = match device {
        Some((id, tries)) => (Some(id), tries.failed_logins, tries.login_wait),
        None => (None, user.failed_logins, user.login_wait),
    };
    if let Some(retry_after_seconds) = wait {
        return Err(AuthError::TooManyAttempts {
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
        .ok_or(AuthError::Internal)?;
    let unused_step = crypto::totp_step(&secret, totp_code)
        .filter(|step| password_ok && *step > user.last_totp_step);

    let Some(step) = unused_step else {
        let lock = lock_minutes(failed + 1);
        match device_id {
            Some(id) => devices::record_failed_login(tx, id, lock).await?,
            None => users::record_failed_login(tx, user.id, lock).await?,
        }
        return Ok(None);
    };
    users::record_code(tx, user.id, step).await?;
    match device_id {
        Some(id) => devices::record_login(tx, id).await?,
        None => users::clear_failed_logins(tx, user.id).await?,
    }
    Ok(Some(Authenticated {
        user_id: user.id,
        device_id,
    }))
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
