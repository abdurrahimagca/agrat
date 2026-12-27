use chacha20poly1305::{
    XChaCha20Poly1305, XNonce,
    aead::{Aead, KeyInit, Payload},
};
use data_encoding::HEXLOWER;
use hmac::{Hmac, Mac};
use serde::{Deserialize, Deserializer, Serialize, Serializer, de::Error};
use sha2::{Digest, Sha256};

const NONCE_LEN: usize = 24;

/// Bytes of a fixed size, sent as lowercase hex.
#[derive(Clone)]
pub struct Hex<const N: usize>([u8; N]);

/// A 256-bit key derived on the client.
pub type LoginKey = Hex<32>;

/// The account key, encrypted on the client. The server can't open it.
pub type LockedKey = Hex<60>;

impl<const N: usize> std::fmt::Debug for Hex<N> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Hex(..)")
    }
}

impl<const N: usize> Serialize for Hex<N> {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&HEXLOWER.encode(&self.0))
    }
}

impl<'de, const N: usize> Deserialize<'de> for Hex<N> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        HEXLOWER
            .decode(String::deserialize(deserializer)?.as_bytes())
            .ok()
            .and_then(|bytes| bytes.try_into().ok())
            .map(Self)
            .ok_or_else(|| D::Error::custom(format!("expected {} lowercase hex characters", N * 2)))
    }
}

#[derive(Clone, Copy)]
pub enum Purpose {
    Password,
    Recovery,
    Kit,
}

/// Keys derived from `AUTH_SECRET`, which is kept outside the database so that a
/// copy of the database alone can't be used to test passwords or read
/// authenticator secrets.
#[derive(Clone)]
pub struct AuthKeys {
    verifier: [u8; 32],
    totp: [u8; 32],
    locked_key: [u8; 32],
}

impl AuthKeys {
    pub fn new(secret: &[u8; 32]) -> Self {
        let derive = |label: &[u8]| mac(secret, &[label]).finalize().into_bytes().into();
        Self {
            verifier: derive(b"agrat login verifier v1"),
            totp: derive(b"agrat totp secret v1"),
            locked_key: derive(b"agrat locked account key v1"),
        }
    }

    fn login_mac(&self, purpose: Purpose, username: &str, key: &LoginKey) -> Hmac<Sha256> {
        let label: &[u8] = match purpose {
            Purpose::Password => b"password:",
            Purpose::Kit => b"kit:",
            Purpose::Recovery => b"recovery:",
        };
        mac(&self.verifier, &[label, &key.0, username.as_bytes()])
    }

    /// What the database stores in place of a login key. A fast hash is enough
    /// because the client already stretched the password.
    pub fn verifier(&self, purpose: Purpose, username: &str, key: &LoginKey) -> Vec<u8> {
        self.login_mac(purpose, username, key)
            .finalize()
            .into_bytes()
            .to_vec()
    }

    /// Compares in constant time.
    pub fn verify(&self, purpose: Purpose, username: &str, key: &LoginKey, stored: &[u8]) -> bool {
        self.login_mac(purpose, username, key)
            .verify_slice(stored)
            .is_ok()
    }

    /// Names tried at sign-in are stored like this, because people sometimes type
    /// their password into the wrong field.
    pub fn name_hash(&self, username: &str) -> Vec<u8> {
        mac(&self.verifier, &[b"username:", username.as_bytes()])
            .finalize()
            .into_bytes()
            .to_vec()
    }

    pub fn seal_totp(&self, username: &str, secret: &[u8]) -> Vec<u8> {
        seal(&self.totp, username, secret)
    }

    /// Returns `None` if the value was changed, belongs to another account or was
    /// sealed with another `AUTH_SECRET`.
    pub fn open_totp(&self, username: &str, sealed: &[u8]) -> Option<Vec<u8>> {
        open(&self.totp, username, sealed)
    }

    /// The client already encrypted this. Without a second layer, a copy of the
    /// database could be used to test passwords against it.
    pub fn seal_locked_key(&self, by: LockedWith, username: &str, key: &LockedKey) -> Vec<u8> {
        seal(&self.locked_key, &by.context(username), &key.0)
    }

    /// Returns `None` in the same cases as `open_totp`, or for the other copy.
    pub fn open_locked_key(
        &self,
        by: LockedWith,
        username: &str,
        sealed: &[u8],
    ) -> Option<LockedKey> {
        let key = open(&self.locked_key, &by.context(username), sealed)?;
        key.try_into().ok().map(Hex)
    }
}

/// Which copy of the account key.
#[derive(Clone, Copy)]
pub enum LockedWith {
    Password,
    Recovery,
}

impl LockedWith {
    fn context(self, username: &str) -> String {
        match self {
            Self::Password => format!("password:{username}"),
            Self::Recovery => format!("recovery:{username}"),
        }
    }
}

fn seal(key: &[u8; 32], context: &str, msg: &[u8]) -> Vec<u8> {
    let nonce = random::<NONCE_LEN>();
    let payload = Payload {
        msg,
        aad: context.as_bytes(),
    };
    let sealed = XChaCha20Poly1305::new(key.into())
        .encrypt(&XNonce::from(nonce), payload)
        .expect("a secret is far below the cipher's size limit");
    [nonce.as_slice(), &sealed].concat()
}

fn open(key: &[u8; 32], context: &str, sealed: &[u8]) -> Option<Vec<u8>> {
    let (nonce, msg) = sealed.split_first_chunk::<NONCE_LEN>()?;
    let payload = Payload {
        msg,
        aad: context.as_bytes(),
    };
    XChaCha20Poly1305::new(key.into())
        .decrypt(&XNonce::from(*nonce), payload)
        .ok()
}

fn mac(key: &[u8; 32], parts: &[&[u8]]) -> Hmac<Sha256> {
    let mut mac = <Hmac<Sha256> as KeyInit>::new_from_slice(key).expect("HMAC takes any key size");
    for part in parts {
        mac.update(part);
    }
    mac
}

pub fn random<const N: usize>() -> [u8; N] {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).expect("the system random source works");
    bytes
}

/// A bearer token with 256 random bits. Only its hash is stored.
pub fn new_token() -> String {
    HEXLOWER.encode(&random::<32>())
}

/// For random tokens only. Anything a person chose needs a slow hash.
pub fn hash(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}

#[cfg(test)]
mod tests;
