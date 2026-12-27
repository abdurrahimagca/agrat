mod api;
mod cookie;
mod extractor;
mod repository;

pub(crate) use api::{
    current_session, device_token, end_session, expired_cookies, list_sessions, logout, signed_in,
};

use crate::{
    Tx,
    contract::SessionInfo,
    crypto::LockedKey,
    device::{self, Device},
    error::AuthError,
};
use sqlx::PgPool;
use uuid::Uuid;

/// The signed-in device. A handler that takes this argument requires a session.
///
/// Native apps send the token in the `Authorization` header. The web app gets it
/// in a cookie that scripts can't read.
pub struct Session {
    pub id: Uuid,
    pub user_id: Uuid,
    pub username: String,
    pub account_key_version: i32,
    pub device_id: Uuid,
}

pub(crate) struct SignIn {
    pub username: String,
    pub account_key_version: i32,
    pub session_id: Uuid,
    pub token: String,
    pub device_token: String,
    pub locked_account_key: LockedKey,
}

pub(crate) async fn issue(
    tx: &mut Tx,
    user_id: Uuid,
    username: String,
    device: Device,
    locked_account_key: LockedKey,
) -> Result<SignIn, AuthError> {
    let (session_id, token, account_key_version) =
        repository::create(tx, user_id, device.id).await?;
    Ok(SignIn {
        account_key_version,
        username,
        session_id,
        token,
        device_token: device.token,
        locked_account_key,
    })
}

async fn authenticate(db: &PgPool, token: &str) -> Result<Session, AuthError> {
    repository::find(db, token)
        .await?
        .ok_or(AuthError::Unauthorized)
}

async fn list(db: &PgPool, current: &Session) -> Result<Vec<SessionInfo>, AuthError> {
    Ok(repository::list(db, current).await?)
}

/// Signing out leaves the device known for its next login.
async fn sign_out(db: &PgPool, current: &Session) -> Result<(), AuthError> {
    Ok(repository::end(db, current.id).await?)
}

/// Remote sign-out forgets the device and all of its sessions.
async fn revoke(db: &PgPool, current: &Session, id: Uuid) -> Result<(), AuthError> {
    if !device::forget(db, current.user_id, id).await? {
        return Err(AuthError::NotFound);
    }
    Ok(())
}
