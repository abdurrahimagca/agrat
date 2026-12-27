mod api;

pub(crate) use api::login;

use crate::{
    auth::{Authenticated, authenticate},
    contract::LoginRequest,
    crypto::AuthKeys,
    device,
    error::AuthError,
    session,
    user::canonical,
};
use sqlx::PgPool;

async fn sign_in(
    db: &PgPool,
    keys: &AuthKeys,
    request: LoginRequest,
    known_device: Option<String>,
) -> Result<session::SignIn, AuthError> {
    let username = canonical(&request.username)?;
    let token = request.device_token.or(known_device);
    let known = match token {
        Some(token) => device::find(db, token).await?,
        None => None,
    };
    let mut tx = db.begin().await?;
    let Some(Authenticated {
        user_id,
        device_id,
        locked_account_key,
    }) = authenticate(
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
        None => device::create(&mut tx, user_id).await?,
    };
    let signed = session::issue(&mut tx, user_id, username, device, locked_account_key).await?;
    tx.commit().await?;
    Ok(signed)
}
