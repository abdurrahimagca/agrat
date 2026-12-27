pub(super) mod api;
mod cookie;
mod extractor;

use crate::auth::{
    contract::SessionInfo,
    error::AuthError,
    repository::{
        Tx,
        devices::{self, Device},
        sessions,
    },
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
    pub device_id: Uuid,
}

pub(super) struct SignIn {
    pub username: String,
    pub session_id: Uuid,
    pub token: String,
    pub device_token: String,
}

pub(super) async fn issue(
    tx: &mut Tx,
    user_id: Uuid,
    username: String,
    device: Device,
) -> Result<SignIn, AuthError> {
    let (session_id, token) = sessions::create(tx, user_id, device.id).await?;
    Ok(SignIn {
        username,
        session_id,
        token,
        device_token: device.token,
    })
}

async fn authenticate(db: &PgPool, token: &str) -> Result<Session, AuthError> {
    sessions::find(db, token)
        .await?
        .ok_or(AuthError::Unauthorized)
}

async fn list(db: &PgPool, current: &Session) -> Result<Vec<SessionInfo>, AuthError> {
    Ok(sessions::list(db, current).await?)
}

/// Signing out leaves the device known for its next login.
async fn logout(db: &PgPool, current: &Session) -> Result<(), AuthError> {
    Ok(sessions::end(db, current.id).await?)
}

/// Remote sign-out forgets the device and all of its sessions.
async fn revoke(db: &PgPool, current: &Session, id: Uuid) -> Result<(), AuthError> {
    if !devices::forget(db, current.user_id, id).await? {
        return Err(AuthError::NotFound);
    }
    Ok(())
}
