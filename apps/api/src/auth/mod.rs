//! Invite-only usernames with a password and mandatory TOTP.
//!
//! Clients stretch passwords with Argon2id and separate login and unlocking
//! keys. Recovery requires a kit credential and a second credential derived
//! from the kit plus a secret phrase. See apps/web/recovery.ts. Only derived
//! credentials cross the network. The server cannot enforce phrase strength.
//!
//! Recovery replaces credentials and sessions only after TOTP enrollment.
mod api;
mod crypto;
mod error;
mod model;
mod repository;
mod service;

mod contract {
    use super::crypto::LoginKey;
    include!(concat!(env!("OUT_DIR"), "/auth_types.rs"));
}

pub(crate) use api::router;
pub use crypto::AuthKeys;
pub use model::Session;
pub use service::invite::create_invite;
