use agrat_files::{
    FileKey,
    Record::{Content, Metadata},
};
use data_encoding::HEXLOWER;

const ID: [u8; 16] = 0x11111111_1111_4111_8111_111111111111_u128.to_be_bytes();
const ACCOUNT: [u8; 32] = [42; 32];

#[test]
fn reads_web_crypto_and_wasm() {
    let mut lines = include_str!("web-v1.txt")
        .lines()
        .map(|line| HEXLOWER.decode(line.as_bytes()).unwrap());
    let key = FileKey::unwrap(ID, &ACCOUNT, 7, &lines.next().unwrap()).unwrap();
    assert_eq!(
        key.open(Content, 3, &lines.next().unwrap()).unwrap(),
        b"merhaba"
    );
}

#[test]
fn records_survive_a_new_account_key() {
    let key = FileKey::generate(ID).unwrap();
    let locked = key.wrap(&ACCOUNT, 1).unwrap();
    let name = key.seal(Metadata, 0, b"title").unwrap();
    let body = key.seal(Content, 0, b"").unwrap();
    let other = FileKey::unwrap(ID, &ACCOUNT, 1, &locked).unwrap();
    let updated = other.wrap(&[9; 32], 2).unwrap();
    let reopened = FileKey::unwrap(ID, &[9; 32], 2, &updated).unwrap();
    assert_eq!(reopened.open(Metadata, 0, &name).unwrap(), b"title");
    assert!(reopened.open(Content, 0, &body).unwrap().is_empty());
    assert_ne!(name, reopened.seal(Metadata, 0, b"title").unwrap());
    assert_ne!(locked, key.wrap(&ACCOUNT, 1).unwrap());
}

#[test]
fn rejects_wrong_context_truncation_and_tampering() {
    let key = FileKey::generate(ID).unwrap();
    let locked = key.wrap(&ACCOUNT, 1).unwrap();
    assert!(key.wrap(&ACCOUNT, 0).is_err());
    assert!(FileKey::unwrap(ID, &[9; 32], 1, &locked).is_err());
    assert!(FileKey::unwrap(ID, &ACCOUNT, 2, &locked).is_err());
    assert!(FileKey::unwrap([0; 16], &ACCOUNT, 1, &locked).is_err());
    let data = key.seal(Content, 4, b"test").unwrap();
    assert!(key.open(Metadata, 4, &data).is_err());
    assert!(key.open(Content, 5, &data).is_err());
    assert!(
        FileKey::generate(ID)
            .unwrap()
            .open(Content, 4, &data)
            .is_err()
    );
    for i in 0..locked.len() {
        assert!(FileKey::unwrap(ID, &ACCOUNT, 1, &locked[..i]).is_err());
        let mut changed = locked.clone();
        changed[i] ^= 1;
        assert!(FileKey::unwrap(ID, &ACCOUNT, 1, &changed).is_err());
    }
    for i in 0..data.len() {
        assert!(key.open(Content, 4, &data[..i]).is_err());
        let mut changed = data.clone();
        changed[i] ^= 1;
        assert!(key.open(Content, 4, &changed).is_err());
    }
}
