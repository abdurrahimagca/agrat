//! Sets up a new authenticator, for a signup or a recovery.
use super::{canonical, session};
use sqlx::PgPool;
use uuid::Uuid;

use crate::auth::{
    contract::{Enrollment, FinishEnrollmentRequest, SignupRequest},
    crypto::{self, AuthKeys, Purpose},
    error::AuthError,
    repository::{
        Tx, devices,
        enrollments::{self, Owner, PendingEnrollment},
        invites,
        users::{self, Credentials},
    },
};

pub(super) async fn start(
    tx: &mut Tx,
    keys: &AuthKeys,
    username: String,
    owner: Owner,
) -> Result<Enrollment, AuthError> {
    let secret = crypto::random::<20>();
    let enrollment_token = crypto::new_token();
    let pending = PendingEnrollment {
        owner,
        totp_secret: keys.seal_totp(&username, &secret),
        username,
    };
    enrollments::replace(tx, &enrollment_token, &pending).await?;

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
async fn complete(
    tx: &mut Tx,
    keys: &AuthKeys,
    request: &FinishEnrollmentRequest,
) -> Result<(Uuid, String), AuthError> {
    let pending = enrollments::take(tx, &request.enrollment_token)
        .await?
        .ok_or(AuthError::Unauthorized)?;
    let username = pending.username;
    let secret = keys
        .open_totp(&username, &pending.totp_secret)
        .ok_or(AuthError::Internal)?;
    let totp_step =
        crypto::totp_step(&secret, &request.totp_code).ok_or(AuthError::Unauthorized)?;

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
) -> Result<Uuid, AuthError> {
    if !invites::consume(tx, invite_hash).await? {
        return Err(AuthError::Unauthorized);
    }
    let id = Uuid::new_v4();
    if !users::create(tx, id, username, credentials).await? {
        return Err(AuthError::UsernameTaken);
    }
    Ok(id)
}

async fn recover_account(
    tx: &mut Tx,
    id: Uuid,
    credentials: &Credentials,
) -> Result<(), AuthError> {
    if !users::replace_credentials(tx, id, credentials).await? {
        return Err(AuthError::InvalidInput);
    }
    devices::forget_all(tx, id).await?;
    Ok(())
}

pub async fn signup(
    db: &PgPool,
    keys: &AuthKeys,
    request: SignupRequest,
) -> Result<Enrollment, AuthError> {
    let invite_hash = crypto::hash(request.invite.trim());
    let mut tx = db.begin().await?;
    // Checked first, so usernames can't be looked up without an invite.
    if !invites::lock(&mut tx, &invite_hash).await? {
        return Err(AuthError::Unauthorized);
    }
    let username = canonical(&request.username)?;
    if users::username_taken(&mut tx, &username).await? {
        return Err(AuthError::UsernameTaken);
    }
    let started = start(&mut tx, keys, username, Owner::Invite(invite_hash)).await?;
    tx.commit().await?;
    Ok(started)
}

pub async fn finish(
    db: &PgPool,
    keys: &AuthKeys,
    request: FinishEnrollmentRequest,
) -> Result<session::SignIn, AuthError> {
    let mut tx = db.begin().await?;
    let (user_id, username) = complete(&mut tx, keys, &request).await?;
    let device = devices::create(&mut tx, user_id).await?;
    let signed = session::issue(&mut tx, user_id, username, device).await?;
    tx.commit().await?;
    Ok(signed)
}
