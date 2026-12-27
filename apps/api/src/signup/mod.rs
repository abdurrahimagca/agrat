mod api;

pub(crate) use api::start_signup;

use crate::{
    contract::{Enrollment, SignupRequest},
    crypto::AuthKeys,
    enrollment::{self, Owner},
    error::AuthError,
    invite, user,
};
use sqlx::PgPool;

async fn start(
    db: &PgPool,
    keys: &AuthKeys,
    request: SignupRequest,
) -> Result<Enrollment, AuthError> {
    let mut tx = db.begin().await?;
    // Checked first, so usernames can't be looked up without an invite.
    let invite_hash = invite::validate(&mut tx, &request.invite).await?;
    let username = user::canonical(&request.username)?;
    if user::username_taken(&mut tx, &username).await? {
        return Err(AuthError::UsernameTaken);
    }
    let started = enrollment::start(&mut tx, keys, username, Owner::Invite(invite_hash)).await?;
    tx.commit().await?;
    Ok(started)
}
