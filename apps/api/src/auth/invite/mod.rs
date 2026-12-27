use super::{
    crypto,
    error::AuthError,
    repository::{Tx, invites},
};
use sqlx::PgPool;

/// Creates a single-use signup code that expires after seven days.
pub async fn create_invite(db: &PgPool) -> sqlx::Result<String> {
    let code = data_encoding::BASE32_NOPAD.encode(&crypto::random::<20>());
    invites::create(db, &code).await?;
    Ok(code)
}

pub(super) async fn validate(tx: &mut Tx, code: &str) -> Result<Vec<u8>, AuthError> {
    let hash = crypto::hash(code.trim());
    if !invites::lock(tx, &hash).await? {
        return Err(AuthError::Unauthorized);
    }
    Ok(hash)
}

pub(super) async fn consume(tx: &mut Tx, hash: &[u8]) -> Result<(), AuthError> {
    if !invites::consume(tx, hash).await? {
        return Err(AuthError::Unauthorized);
    }
    Ok(())
}
