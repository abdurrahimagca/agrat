pub(super) mod api;

use super::{
    contract::{Enrollment, SignupRequest},
    crypto::AuthKeys,
    enrollment,
    error::AuthError,
    invite,
    repository::{enrollments::Owner, users},
    username::canonical,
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
    let username = canonical(&request.username)?;
    if users::username_taken(&mut tx, &username).await? {
        return Err(AuthError::UsernameTaken);
    }
    let started = enrollment::start(&mut tx, keys, username, Owner::Invite(invite_hash)).await?;
    tx.commit().await?;
    Ok(started)
}
