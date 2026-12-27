//! Checks a recovery kit and its secret answer.
use sqlx::PgPool;

use super::{
    crypto::{AuthKeys, Purpose},
    login::lock_minutes,
    store::{self, Tx, User},
    types::RecoveryKeys,
};
use crate::error::ApiError;

/// Returns the locked user and the open transaction. A wrong answer is saved first.
pub async fn authenticate(
    db: &PgPool,
    keys: &AuthKeys,
    username: &str,
    recovery: &RecoveryKeys,
) -> Result<(Tx, User), ApiError> {
    let mut tx = db.begin().await?;
    let user = store::lock_user(&mut tx, username)
        .await?
        .ok_or(ApiError::Unauthorized)?;

    // The kit key is random, so guessing it is hopeless and needs no limit.
    // Counting it would let anyone who knows a username lock out its owner.
    let kit_ok = user
        .kit_verifier
        .as_ref()
        .is_some_and(|stored| keys.verify(Purpose::Kit, username, &recovery.kit_key, stored));
    if !kit_ok {
        return Err(ApiError::Unauthorized);
    }

    // From here on it's the owner or someone with a stolen kit, guessing the answer.
    if let Some(retry_after_seconds) = user.recovery_wait {
        return Err(ApiError::TooManyAttempts {
            retry_after_seconds,
        });
    }
    if !keys.verify(
        Purpose::Recovery,
        username,
        &recovery.answer_key,
        &user.recovery_verifier,
    ) {
        let lock = lock_minutes(user.failed_recoveries + 1);
        store::record_failed_recovery(&mut tx, user.id, lock).await?;
        tx.commit().await?;
        return Err(ApiError::Unauthorized);
    }
    store::record_recovery(&mut tx, user.id).await?;
    Ok((tx, user))
}
