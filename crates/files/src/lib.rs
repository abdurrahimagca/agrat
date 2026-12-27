//! Encryption for independent file records. The caller supplies the expected file
//! ID, record kind and position from outside the encrypted record.
use chacha20poly1305::{
    XChaCha20Poly1305, XNonce,
    aead::{Aead, KeyInit, Payload},
};
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;
use zeroize::Zeroizing;

#[cfg(not(target_arch = "wasm32"))]
mod native;

const FORMAT: u8 = 1;

#[derive(Debug, PartialEq, Eq)]
pub enum Error {
    InvalidInput,
    Randomness,
    Encryption,
    CannotOpen,
}

#[cfg(target_arch = "wasm32")]
impl From<Error> for JsValue {
    fn from(error: Error) -> Self {
        JsValue::from_str(&format!("{error:?}"))
    }
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
#[derive(Clone, Copy)]
#[repr(u8)]
pub enum Record {
    Metadata = 1,
    Content = 2,
    /// Where someone stopped reading.
    Place = 3,
    /// The text read from a picture of a page. The index is the page number.
    PageText = 4,
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub struct FileKey {
    id: [u8; 16],
    key: Zeroizing<[u8; 32]>,
}

// The browser uses this same context with its non-exportable Web Crypto account key.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub fn wrapping_context(id: &[u8], version: i32) -> Result<Vec<u8>, Error> {
    if id.len() != 16 || version <= 0 {
        return Err(Error::InvalidInput);
    }
    Ok([
        b"agrat/file-key/".as_slice(),
        &[FORMAT],
        id,
        &version.to_be_bytes(),
    ]
    .concat())
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
impl FileKey {
    #[cfg(target_arch = "wasm32")]
    pub fn import(id: &[u8], raw: Vec<u8>) -> Result<FileKey, Error> {
        let raw = Zeroizing::new(raw);
        Ok(Self {
            id: id.try_into().map_err(|_| Error::InvalidInput)?,
            key: Zeroizing::new(raw.as_slice().try_into().map_err(|_| Error::InvalidInput)?),
        })
    }

    pub fn seal(&self, kind: Record, index: u32, data: &[u8]) -> Result<Vec<u8>, Error> {
        let mut nonce = [0; 24];
        getrandom::fill(&mut nonce).map_err(|_| Error::Randomness)?;
        let aad = self.context(kind, index);
        let encrypted = XChaCha20Poly1305::new((&*self.key).into())
            .encrypt(
                &XNonce::from(nonce),
                Payload {
                    msg: data,
                    aad: &aad,
                },
            )
            .map_err(|_| Error::Encryption)?;
        Ok([&[FORMAT][..], &nonce, &encrypted].concat())
    }

    pub fn open(&self, kind: Record, index: u32, sealed: &[u8]) -> Result<Vec<u8>, Error> {
        let [FORMAT, rest @ ..] = sealed else {
            return Err(Error::CannotOpen);
        };
        let (nonce, msg) = rest.split_first_chunk::<24>().ok_or(Error::CannotOpen)?;
        let aad = self.context(kind, index);
        XChaCha20Poly1305::new((&*self.key).into())
            .decrypt(&XNonce::from(*nonce), Payload { msg, aad: &aad })
            .map_err(|_| Error::CannotOpen)
    }
}

impl FileKey {
    // Account key rotation must not require rewriting the records.
    fn context(&self, kind: Record, index: u32) -> Vec<u8> {
        [
            b"agrat/file-record/".as_slice(),
            &[FORMAT],
            &self.id,
            &[kind as u8],
            &index.to_be_bytes(),
        ]
        .concat()
    }
}
