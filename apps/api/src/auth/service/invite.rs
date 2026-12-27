use crate::auth::{crypto, repository::invites};
use sqlx::PgPool;

/// Creates a single-use signup code that expires after seven days.
pub async fn create_invite(db: &PgPool) -> sqlx::Result<String> {
    let code = data_encoding::BASE32_NOPAD.encode(&crypto::random::<20>());
    invites::create(db, &code).await?;
    Ok(code)
}
