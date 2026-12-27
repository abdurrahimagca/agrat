//! Checks a recovery kit and its secret answer.
pub(super) mod api;

use sqlx::PgPool;

use crate::auth::{
    Session,
    contract::{Enrollment, RecoveryRequest, RotateRecoveryRequest},
    crypto::{AuthKeys, Purpose},
    error::AuthError,
    repository::{
        enrollments::{self, Owner},
        users,
    },
};

use super::{
    credentials::{Authenticated, authenticate, lock_minutes},
    enrollment,
    username::canonical,
};

async fn start(
    db: &PgPool,
    keys: &AuthKeys,
    request: RecoveryRequest,
) -> Result<Enrollment, AuthError> {
    let username = canonical(&request.username)?;
    let recovery = &request.recovery;
    let mut tx = db.begin().await?;
    let user = users::lock(&mut tx, &username)
        .await?
        .ok_or(AuthError::Unauthorized)?;

    // The kit key is random, so guessing it is hopeless and needs no limit.
    // Counting it would let anyone who knows a username lock out its owner.
    let kit_ok = user
        .kit_verifier
        .as_ref()
        .is_some_and(|stored| keys.verify(Purpose::Kit, &username, &recovery.kit_key, stored));
    if !kit_ok {
        return Err(AuthError::Unauthorized);
    }

    // From here on it's the owner or someone with a stolen kit, guessing the answer.
    if let Some(retry_after_seconds) = user.recovery_wait {
        return Err(AuthError::TooManyAttempts {
            retry_after_seconds,
        });
    }
    if !keys.verify(
        Purpose::Recovery,
        &username,
        &recovery.answer_key,
        &user.recovery_verifier,
    ) {
        let lock = lock_minutes(user.failed_recoveries + 1);
        users::record_failed_recovery(&mut tx, user.id, lock).await?;
        tx.commit().await?;
        return Err(AuthError::Unauthorized);
    }
    users::record_recovery(&mut tx, user.id).await?;
    let started = enrollment::start(&mut tx, keys, username, Owner::User(user.id)).await?;
    tx.commit().await?;
    Ok(started)
}

async fn rotate(
    db: &PgPool,
    keys: &AuthKeys,
    session: &Session,
    request: RotateRecoveryRequest,
) -> Result<(), AuthError> {
    let username = &session.username;
    let mut tx = db.begin().await?;
    let Some(Authenticated { user_id, .. }) = authenticate(
        &mut tx,
        keys,
        username,
        &request.password_key,
        &request.totp_code,
        Some(session.device_id),
    )
    .await?
    else {
        tx.commit().await?;
        return Err(AuthError::Unauthorized);
    };
    let kit = keys.verifier(Purpose::Kit, username, &request.recovery.kit_key);
    let answer = keys.verifier(Purpose::Recovery, username, &request.recovery.answer_key);
    if !users::replace_kit(&mut tx, user_id, &kit, &answer).await? {
        return Err(AuthError::InvalidInput);
    }
    enrollments::cancel_recovery(&mut tx, user_id).await?;
    tx.commit().await?;
    Ok(())
}
