//! Authenticator setup and time-based codes. Callers enforce replay policy.
use std::time::{SystemTime, UNIX_EPOCH};
use totp_rs::{Builder, Totp};

/// Generate a fresh 160-bit secret for enrollment.
pub fn new_secret() -> [u8; 20] {
    let mut secret = [0; 20];
    getrandom::fill(&mut secret).expect("the system random source works");
    secret
}

/// Encode a secret for entry into an authenticator app.
pub fn base32(secret: &[u8]) -> String {
    data_encoding::BASE32_NOPAD.encode(secret)
}

/// SHA-1, six digits and 30 seconds, because authenticator apps often ignore
/// other settings. Codes from one step either side are accepted.
fn totp(secret: &[u8]) -> Option<Totp> {
    Builder::new().with_secret(secret).build().ok()
}

/// The time step the code belongs to, or `None` if it's wrong.
pub fn verified_step(secret: &[u8], code: &str) -> Option<i64> {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_secs();
    verified_step_at(secret, code, now)
}

fn verified_step_at(secret: &[u8], code: &str, now: u64) -> Option<i64> {
    totp(secret)?.check(code, now)?.try_into().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn totp_matches_rfc_6238() {
        // The RFC lists eight digits, 94287082. Six-digit codes are the last six.
        let secret = b"12345678901234567890";
        assert_eq!(verified_step_at(secret, "287082", 59), Some(1));
        assert_eq!(verified_step_at(secret, "287082", 60), Some(1));
        assert_eq!(verified_step_at(secret, "287082", 90), None);
        assert_eq!(verified_step_at(secret, "invalid", 59), None);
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
