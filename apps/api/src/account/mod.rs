//! Changes to an account that need the password and a fresh code again.
mod api;

pub(crate) use api::{change_password, delete_account};

use crate::{
    Tx,
    auth::{Authenticated, authenticate},
    contract::{ChangePasswordRequest, DeleteAccountRequest},
    crypto::{AuthKeys, LockedWith, LoginKey, Purpose},
    device,
    error::AuthError,
    session::Session,
    user,
};
use sqlx::PgPool;
use uuid::Uuid;

/// Returns a transaction that holds the user's row lock.
async fn confirm(
    db: &PgPool,
    keys: &AuthKeys,
    session: &Session,
    password_key: &LoginKey,
    totp_code: &str,
) -> Result<(Tx, Uuid), AuthError> {
    let mut tx = db.begin().await?;
    let confirmed = authenticate(
        &mut tx,
        keys,
        &session.username,
        password_key,
        totp_code,
        Some(session.device_id),
    )
    .await?;
    let Some(Authenticated { user_id, .. }) = confirmed else {
        // Keeps the count of wrong tries.
        tx.commit().await?;
        return Err(AuthError::Unauthorized);
    };
    Ok((tx, user_id))
}

/// Someone who knew the old password may be signed in, so only this device stays.
async fn change(
    db: &PgPool,
    keys: &AuthKeys,
    session: &Session,
    request: ChangePasswordRequest,
) -> Result<(), AuthError> {
    let (mut tx, user_id) =
        confirm(db, keys, session, &request.password_key, &request.totp_code).await?;
    let username = &session.username;
    let verifier = keys.verifier(Purpose::Password, username, &request.new_password_key);
    let locked_key =
        keys.seal_locked_key(LockedWith::Password, username, &request.locked_account_key);
    user::replace_password(&mut tx, user_id, &verifier, &locked_key).await?;
    device::forget_others(&mut tx, user_id, session.device_id).await?;
    tx.commit().await?;
    Ok(())
}

async fn delete(
    db: &PgPool,
    storage: &crate::storage::Storage,
    keys: &AuthKeys,
    session: &Session,
    request: DeleteAccountRequest,
) -> Result<(), AuthError> {
    let (mut tx, user_id) =
        confirm(db, keys, session, &request.password_key, &request.totp_code).await?;
    let uploads = sqlx::query!(
        "SELECT upload_id, chunks FROM agrat.uploads WHERE owner=$1",
        user_id
    )
    .fetch_all(&mut *tx)
    .await?;
    user::delete(&mut tx, user_id).await?;
    tx.commit().await?;
    let storage = storage.clone();
    tokio::spawn(async move {
        for upload in uploads {
            for index in 0..upload.chunks as u32 {
                if storage
                    .delete(crate::storage::Chunk {
                        upload_id: upload.upload_id,
                        index,
                    })
                    .await
                    .is_err()
                {
                    eprintln!("Failed to remove an encrypted upload chunk");
                }
            }
        }
    });
    Ok(())
}
