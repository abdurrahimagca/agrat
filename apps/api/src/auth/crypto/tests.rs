use super::*;

const ACCOUNT: &str = "0123456789012345";

#[test]
fn verifiers_are_bound_to_key_purpose_account_and_server_secret() {
    let keys = AuthKeys::new(&[1; 32]);
    let key = LoginKey([2; 32]);
    let stored = keys.verifier(Purpose::Password, ACCOUNT, &key);
    assert!(keys.verify(Purpose::Password, ACCOUNT, &key, &stored));
    assert!(!keys.verify(Purpose::Password, ACCOUNT, &LoginKey([3; 32]), &stored));
    assert!(!keys.verify(Purpose::Recovery, ACCOUNT, &key, &stored));
    assert!(!keys.verify(Purpose::Password, "9999999999999999", &key, &stored));
    assert!(!AuthKeys::new(&[9; 32]).verify(Purpose::Password, ACCOUNT, &key, &stored));
}

#[test]
fn totp_secrets_open_only_for_their_account() {
    let keys = AuthKeys::new(&[1; 32]);
    let mut sealed = keys.seal_totp(ACCOUNT, b"secret");
    assert_ne!(sealed, keys.seal_totp(ACCOUNT, b"secret"));
    assert_eq!(keys.open_totp(ACCOUNT, &sealed).unwrap(), b"secret");
    assert!(keys.open_totp("9999999999999999", &sealed).is_none());
    assert!(
        AuthKeys::new(&[9; 32])
            .open_totp(ACCOUNT, &sealed)
            .is_none()
    );
    *sealed.last_mut().unwrap() ^= 1;
    assert!(keys.open_totp(ACCOUNT, &sealed).is_none());
    assert!(keys.open_totp(ACCOUNT, b"short").is_none());
}

#[test]
fn totp_matches_rfc_6238() {
    // The RFC lists eight digits, 94287082. Six-digit codes are the last six.
    let code = totp(b"12345678901234567890").unwrap().generate(59);
    assert_eq!(code.to_string(), "287082");
}
