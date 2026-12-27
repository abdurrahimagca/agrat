//! Invite-only usernames with a password and mandatory TOTP.
//!
//! Clients stretch passwords with Argon2id and separate login and unlocking
//! keys. Recovery requires a kit credential and a second credential derived
//! from the kit plus a secret phrase. See apps/web/password.ts and recovery.ts. Only derived
//! credentials cross the network. The server cannot enforce phrase strength.
//!
//! Recovery replaces credentials and sessions only after TOTP enrollment.
mod credentials;

// Keep the public library interface stable for the API binaries and consumers.
pub use crate::{crypto::AuthKeys, invite::create_invite, session::Session};
pub(crate) use credentials::{Authenticated, authenticate, lock_minutes};
