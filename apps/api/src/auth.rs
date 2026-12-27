//! Invite-only usernames with a password and mandatory TOTP.
//!
//! Clients stretch passwords with Argon2id and separate login and unlocking
//! keys. Recovery requires a kit credential and a second credential derived
//! from the kit plus a secret phrase. See apps/web/recovery.ts. Only derived
//! credentials cross the network. The server cannot enforce phrase strength.
//!
//! Recovery replaces credentials and sessions only after TOTP enrollment.
mod cookie;
mod crypto;
mod device;
mod enrollment;
mod login;
mod recovery;
mod routes;
mod session;
mod store;
mod types;

pub use crypto::AuthKeys;
pub use routes::router;
pub use session::Session;

use sqlx::PgPool;

/// Creates a single-use signup code that expires after seven days.
pub async fn create_invite(db: &PgPool) -> sqlx::Result<String> {
    let code = data_encoding::BASE32_NOPAD.encode(&crypto::random::<20>());
    store::add_invite(db, &code).await?;
    Ok(code)
}
