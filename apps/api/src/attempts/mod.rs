//! Limits wrong logins from unknown devices, whether or not the name has an account.
mod repository;

pub(crate) use repository::{clear, lock, record_failed};
