//! Sets up a new authenticator, for a signup or a recovery.
mod api;
mod repository;

pub(crate) use api::finish_enrollment;
use repository::PendingEnrollment;
pub(crate) use repository::{Owner, cancel_recovery};

use crate::{
    Tx, attempts,
    contract::{Enrollment, FinishEnrollmentRequest},
    crypto::{self, AuthKeys, LockedWith, Purpose},
    device,
    error::AuthError,
    invite, session,
    user::{self, Credentials},
};
use sqlx::PgPool;
use uuid::Uuid;

pub(crate) async fn start(
    tx: &mut Tx,
    keys: &AuthKeys,
    username: String,
    owner: Owner,
) -> Result<Enrollment, AuthError> {
    let secret = agrat_totp::new_secret();
    let enrollment_token = crypto::new_token();
    let pending = PendingEnrollment {
        owner,
        totp_secret: keys.seal_totp(&username, &secret),
        username,
    };
    repository::replace(tx, &enrollment_token, &pending).await?;

    let username = pending.username;
    let totp_secret = agrat_totp::base32(&secret);
    Ok(Enrollment {
        totp_uri: format!("otpauth://totp/agrat:{username}?secret={totp_secret}&issuer=agrat"),
        enrollment_token,
        username,
        totp_secret,
        locked_account_key: None,
    })
}

/// Creates or recovers the account and returns its ID and username. Any error
/// rolls back, so a mistyped code can be tried again.
async fn complete(
    tx: &mut Tx,
    keys: &AuthKeys,
    request: &FinishEnrollmentRequest,
) -> Result<(Uuid, String), AuthError> {
    let pending = repository::take(tx, &request.enrollment_token)
        .await?
        .ok_or(AuthError::Unauthorized)?;
    let username = pending.username;
    let secret = keys
        .open_totp(&username, &pending.totp_secret)
        .ok_or(AuthError::Internal)?;
    let totp_step =
        agrat_totp::verified_step(&secret, &request.totp_code).ok_or(AuthError::Unauthorized)?;

    let recovery = &request.recovery;
    let credentials = Credentials {
        password_verifier: keys.verifier(Purpose::Password, &username, &request.password_key),
        recovery_verifier: keys.verifier(Purpose::Recovery, &username, &recovery.answer_key),
        kit_verifier: keys.verifier(Purpose::Kit, &username, &recovery.kit_key),
        totp_secret: pending.totp_secret,
        totp_step,
        password_locked_key: keys.seal_locked_key(
            LockedWith::Password,
            &username,
            &request.locked_keys.password,
        ),
        recovery_locked_key: keys.seal_locked_key(
            LockedWith::Recovery,
            &username,
            &request.locked_keys.recovery,
        ),
    };
    let user_id = match pending.owner {
        Owner::Invite(hash) => create_account(tx, &hash, &username, &credentials).await?,
        Owner::User(id) => {
            recover_account(tx, id, &credentials).await?;
            attempts::clear(tx, &keys.name_hash(&username)).await?;
            id
        }
    };
    Ok((user_id, username))
}

async fn create_account(
    tx: &mut Tx,
    invite_hash: &[u8],
    username: &str,
    credentials: &Credentials,
) -> Result<Uuid, AuthError> {
    invite::consume(tx, invite_hash).await?;
    let id = Uuid::new_v4();
    if !user::create(tx, id, username, credentials).await? {
        return Err(AuthError::UsernameTaken);
    }
    Ok(id)
}

async fn recover_account(
    tx: &mut Tx,
    id: Uuid,
    credentials: &Credentials,
) -> Result<(), AuthError> {
    if !user::replace_credentials(tx, id, credentials).await? {
        return Err(AuthError::InvalidInput);
    }
    device::forget_all(tx, id).await?;
    Ok(())
}

async fn finish(
    db: &PgPool,
    keys: &AuthKeys,
    request: FinishEnrollmentRequest,
) -> Result<session::SignIn, AuthError> {
    let mut tx = db.begin().await?;
    let (user_id, username) = complete(&mut tx, keys, &request).await?;
    let device = device::create(&mut tx, user_id).await?;
    let signed = session::issue(
        &mut tx,
        user_id,
        username,
        device,
        request.locked_keys.password,
    )
    .await?;
    tx.commit().await?;
    Ok(signed)
}
