//! Authenticator setup and time-based codes. Callers enforce replay policy.
use std::time::{SystemTime, UNIX_EPOCH};
use totp_rs::{Builder, Totp};

pub(crate) fn new_secret() -> [u8; 20] {
    let mut secret = [0; 20];
    getrandom::fill(&mut secret).expect("the system random source works");
    secret
}

pub(crate) fn base32(secret: &[u8]) -> String {
    data_encoding::BASE32_NOPAD.encode(secret)
}

/// SHA-1, six digits and 30 seconds, because authenticator apps often ignore
/// other settings. Codes from one step either side are accepted.
fn totp(secret: &[u8]) -> Option<Totp> {
    Builder::new().with_secret(secret).build().ok()
}

/// The time step the code belongs to, or `None` if it's wrong.
pub(crate) fn verified_step(secret: &[u8], code: &str) -> Option<i64> {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_secs();
    totp(secret)?.check(code, now)?.try_into().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn totp_matches_rfc_6238() {
        // The RFC lists eight digits, 94287082. Six-digit codes are the last six.
        let code = totp(b"12345678901234567890").unwrap().generate(59);
        assert_eq!(code.to_string(), "287082");
    }

    #[test]
    fn enrollment_secret_round_trips_without_padding() {
        let secret = new_secret();
        let encoded = base32(&secret);
        assert_eq!(encoded.len(), 32);
        assert_eq!(
            data_encoding::BASE32_NOPAD
                .decode(encoded.as_bytes())
                .unwrap(),
            secret
        );
    }
}
