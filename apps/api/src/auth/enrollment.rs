//! Sets up a new authenticator, for a signup or a recovery.
use uuid::Uuid;

use super::{
    crypto::{self, AuthKeys, Purpose},
    device,
    store::{self, Credentials, Owner, PendingEnrollment, Tx},
    types::{Enrollment, FinishEnrollmentRequest},
};
use crate::error::ApiError;

pub async fn start(
    tx: &mut Tx,
    keys: &AuthKeys,
    username: String,
    owner: Owner,
) -> Result<Enrollment, ApiError> {
    let secret = crypto::random::<20>();
    let enrollment_token = crypto::new_token();
    let pending = PendingEnrollment {
        owner,
        totp_secret: keys.seal_totp(&username, &secret),
        username,
    };
    store::add_enrollment(tx, &enrollment_token, &pending).await?;

    let username = pending.username;
    let totp_secret = data_encoding::BASE32_NOPAD.encode(&secret);
    Ok(Enrollment {
        totp_uri: format!("otpauth://totp/agrat:{username}?secret={totp_secret}&issuer=agrat"),
        enrollment_token,
        username,
        totp_secret,
    })
}

/// Creates or recovers the account and returns its ID and username. Any error
/// rolls back, so a mistyped code can be tried again.
pub async fn finish(
    tx: &mut Tx,
    keys: &AuthKeys,
    request: &FinishEnrollmentRequest,
) -> Result<(Uuid, String), ApiError> {
    let pending = store::take_enrollment(tx, &request.enrollment_token)
        .await?
        .ok_or(ApiError::Unauthorized)?;
    let username = pending.username;
    let secret = keys
        .open_totp(&username, &pending.totp_secret)
        .ok_or(ApiError::Internal)?;
    let totp_step = crypto::totp_step(&secret, &request.totp_code).ok_or(ApiError::Unauthorized)?;

    let recovery = &request.recovery;
    let credentials = Credentials {
        password_verifier: keys.verifier(Purpose::Password, &username, &request.password_key),
        recovery_verifier: keys.verifier(Purpose::Recovery, &username, &recovery.answer_key),
        kit_verifier: keys.verifier(Purpose::Kit, &username, &recovery.kit_key),
        totp_secret: pending.totp_secret,
        totp_step,
    };
    let user_id = match pending.owner {
        Owner::Invite(hash) => create_account(tx, &hash, &username, &credentials).await?,
        Owner::User(id) => {
            recover_account(tx, id, &credentials).await?;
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
) -> Result<Uuid, ApiError> {
    if !store::use_invite(tx, invite_hash).await? {
        return Err(ApiError::Unauthorized);
    }
    let id = Uuid::new_v4();
    if !store::create_user(tx, id, username, credentials).await? {
        return Err(ApiError::UsernameTaken);
    }
    Ok(id)
}

async fn recover_account(tx: &mut Tx, id: Uuid, credentials: &Credentials) -> Result<(), ApiError> {
    if !store::replace_credentials(tx, id, credentials).await? {
        return Err(ApiError::InvalidInput);
    }
    device::forget_all(tx, id).await?;
    Ok(())
}
