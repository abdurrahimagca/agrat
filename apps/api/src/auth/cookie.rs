//! Cookies for the web app. Scripts can't read them.
use axum::http::{HeaderMap, HeaderValue, header::COOKIE};

pub const SESSION: &str = "__Host-agrat";
/// Outlives the session, so the browser is still known after signing out.
pub const DEVICE: &str = "__Host-agrat-device";

pub fn read<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers
        .get_all(COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find_map(|(key, value)| (key == name).then_some(value))
}

/// Lasts as long as browsers allow. The server decides when a token expires.
pub fn set(name: &str, token: &str) -> HeaderValue {
    build(name, token, 400 * 24 * 60 * 60)
}

pub fn expire(name: &str) -> HeaderValue {
    build(name, "", 0)
}

fn build(name: &str, value: &str, max_age: u32) -> HeaderValue {
    format!("{name}={value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age={max_age}")
        .try_into()
        .expect("tokens are hex")
}
