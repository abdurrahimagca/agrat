mod repository;

use crate::{Tx, crypto, error::AuthError};
use sqlx::PgPool;

/// Creates a single-use signup code that expires after seven days.
pub async fn create_invite(db: &PgPool) -> sqlx::Result<String> {
    let code = data_encoding::BASE32_NOPAD.encode(&crypto::random::<20>());
    repository::create(db, &code).await?;
    Ok(code)
}

pub(crate) async fn validate(tx: &mut Tx, code: &str) -> Result<Vec<u8>, AuthError> {
    let hash = crypto::hash(code.trim());
    if !repository::lock(tx, &hash).await? {
        return Err(AuthError::Unauthorized);
    }
    Ok(hash)
}

pub(crate) async fn consume(tx: &mut Tx, hash: &[u8]) -> Result<(), AuthError> {
    if !repository::consume(tx, hash).await? {
        return Err(AuthError::Unauthorized);
    }
    Ok(())
}
