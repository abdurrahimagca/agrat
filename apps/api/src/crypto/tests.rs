use super::*;

const ACCOUNT: &str = "0123456789012345";

#[test]
fn verifiers_are_bound_to_key_purpose_account_and_server_secret() {
    let keys = AuthKeys::new(&[1; 32]);
    let key = Hex([2; 32]);
    let stored = keys.verifier(Purpose::Password, ACCOUNT, &key);
    assert!(keys.verify(Purpose::Password, ACCOUNT, &key, &stored));
    assert!(!keys.verify(Purpose::Password, ACCOUNT, &Hex([3; 32]), &stored));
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
fn locked_keys_open_only_for_their_account_and_purpose() {
    use LockedWith::{Password, Recovery};
    let keys = AuthKeys::new(&[1; 32]);
    let sealed = keys.seal_locked_key(Password, ACCOUNT, &Hex([2; 60]));
    let open = |keys: &AuthKeys, by, name| keys.open_locked_key(by, name, &sealed);
    assert_eq!(open(&keys, Password, ACCOUNT).unwrap().0, [2; 60]);
    assert!(open(&keys, Recovery, ACCOUNT).is_none());
    assert!(open(&keys, Password, "9999999999999999").is_none());
    assert!(open(&AuthKeys::new(&[9; 32]), Password, ACCOUNT).is_none());
}
