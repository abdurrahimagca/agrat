//! Shared wire types for the /auth endpoints.
use crate::crypto::LoginKey;
include!(concat!(env!("OUT_DIR"), "/auth_types.rs"));
