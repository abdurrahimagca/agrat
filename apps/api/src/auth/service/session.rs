use crate::auth::{
    contract::SessionInfo,
    error::AuthError,
    model::Session,
    repository::{
        Tx,
        devices::{self, Device},
        sessions,
    },
};
use sqlx::PgPool;
use uuid::Uuid;

pub struct SignIn {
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

pub async fn authenticate(db: &PgPool, token: &str) -> Result<Session, AuthError> {
    sessions::find(db, token)
        .await?
        .ok_or(AuthError::Unauthorized)
}

pub async fn list(db: &PgPool, current: &Session) -> Result<Vec<SessionInfo>, AuthError> {
    Ok(sessions::list(db, current).await?)
}

/// Signing out leaves the device known for its next login.
pub async fn logout(db: &PgPool, current: &Session) -> Result<(), AuthError> {
    Ok(sessions::end(db, current.id).await?)
}

/// Remote sign-out forgets the device and all of its sessions.
pub async fn revoke(db: &PgPool, current: &Session, id: Uuid) -> Result<(), AuthError> {
    if !devices::forget(db, current.user_id, id).await? {
        return Err(AuthError::NotFound);
    }
    Ok(())
}
