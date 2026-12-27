//! Password and TOTP checks shared by sign-in and recovery kit rotation.
use crate::{
    Tx, attempts,
    crypto::{AuthKeys, LockedKey, LockedWith, LoginKey, Purpose},
    device,
    error::AuthError,
    user::{self, User},
};
use uuid::Uuid;

/// Wrong tries before a lock starts. Each further one doubles the wait, from one
/// minute up to an hour.
const FREE_TRIES: i32 = 5;

pub(crate) struct Authenticated {
    pub user_id: Uuid,
    /// The device passed in, if it really is one of this user's.
    pub device_id: Option<Uuid>,
    pub locked_account_key: LockedKey,
}

/// Wrong tries from a known device count on that device, and all others on the
/// name. Neither lock affects the other, so strangers can't lock out the owner.
/// Names without an account lock the same way, so a lock doesn't reveal that one
/// exists.
///
/// None means a failed attempt was recorded. The caller must commit it.
pub(crate) async fn authenticate(
    tx: &mut Tx,
    keys: &AuthKeys,
    username: &str,
    password_key: &LoginKey,
    totp_code: &str,
    device_id: Option<Uuid>,
) -> Result<Option<Authenticated>, AuthError> {
    let user = user::lock(tx, username).await?;
    let device = match (&user, device_id) {
        (Some(user), Some(id)) => device::lock(tx, user.id, id)
            .await?
            .map(|tries| (id, tries)),
        _ => None,
    };
    let name_hash = keys.name_hash(username);
    let (device_id, tries) = match device {
        Some((id, tries)) => (Some(id), tries),
        None => (None, attempts::lock(tx, &name_hash).await?),
    };
    if let Some(retry_after_seconds) = tries.login_wait {
        return Err(AuthError::TooManyAttempts {
            retry_after_seconds,
        });
    }

    let verified = match user {
        Some(user) => {
            unused_step(keys, username, &user, password_key, totp_code)?.map(|step| (user, step))
        }
        None => None,
    };
    let Some((user, step)) = verified else {
        let lock = lock_minutes(tries.failed_logins + 1);
        match device_id {
            Some(id) => device::record_failed_login(tx, id, lock).await?,
            None => attempts::record_failed(tx, &name_hash, lock).await?,
        }
        return Ok(None);
    };
    user::record_code(tx, user.id, step).await?;
    match device_id {
        Some(id) => device::record_login(tx, id).await?,
        None => attempts::clear(tx, &name_hash).await?,
    }
    Ok(Some(Authenticated {
        user_id: user.id,
        device_id,
        locked_account_key: keys
            .open_locked_key(LockedWith::Password, username, &user.password_locked_key)
            .ok_or(AuthError::Internal)?,
    }))
}

/// The code's time step, if the password is right and the code wasn't used before.
fn unused_step(
    keys: &AuthKeys,
    username: &str,
    user: &User,
    password_key: &LoginKey,
    totp_code: &str,
) -> Result<Option<i64>, AuthError> {
    let password_ok = keys.verify(
        Purpose::Password,
        username,
        password_key,
        &user.password_verifier,
    );
    let secret = keys
        .open_totp(username, &user.totp_secret)
        .ok_or(AuthError::Internal)?;
    Ok(agrat_totp::verified_step(&secret, totp_code)
        .filter(|step| password_ok && *step > user.last_totp_step))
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
