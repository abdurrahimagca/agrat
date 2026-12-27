use super::{Error, FORMAT, FileKey, wrapping_context};
use aes_gcm::{
    Aes256Gcm, KeyInit, Nonce,
    aead::{Aead, Payload},
};
use zeroize::Zeroizing;

impl FileKey {
    pub fn generate(id: [u8; 16]) -> Result<Self, Error> {
        let mut key = Zeroizing::new([0; 32]);
        getrandom::fill(key.as_mut()).map_err(|_| Error::Randomness)?;
        Ok(Self { id, key })
    }

    pub fn wrap(&self, account: &[u8; 32], version: i32) -> Result<Vec<u8>, Error> {
        let aad = wrapping_context(&self.id, version)?;
        let mut iv = [0; 12];
        getrandom::fill(&mut iv).map_err(|_| Error::Randomness)?;
        let encrypted = Aes256Gcm::new(account.into())
            .encrypt(
                &Nonce::from(iv),
                Payload {
                    msg: self.key.as_ref(),
                    aad: &aad,
                },
            )
            .map_err(|_| Error::Encryption)?;
        Ok([&[FORMAT][..], &iv, &encrypted].concat())
    }

    pub fn unwrap(
        id: [u8; 16],
        account: &[u8; 32],
        version: i32,
        wrapped: &[u8],
    ) -> Result<Self, Error> {
        let aad = wrapping_context(&id, version)?;
        if wrapped.len() != 61 || wrapped[0] != FORMAT {
            return Err(Error::CannotOpen);
        }
        let (iv, msg) = wrapped[1..]
            .split_first_chunk::<12>()
            .ok_or(Error::CannotOpen)?;
        let raw = Zeroizing::new(
            Aes256Gcm::new(account.into())
                .decrypt(&Nonce::from(*iv), Payload { msg, aad: &aad })
                .map_err(|_| Error::CannotOpen)?,
        );
        let mut key = Zeroizing::new([0; 32]);
        key.copy_from_slice(&raw);
        Ok(Self { id, key })
    }
}
