pub mod enrollment;
pub mod invite;
pub mod login;
pub mod recovery;
pub mod session;

use super::error::AuthError;

/// Usernames are 3 to 32 ASCII letters, digits or underscores, in lowercase.
fn canonical(name: &str) -> Result<String, AuthError> {
    let name = name.trim().to_ascii_lowercase();
    if !(3..=32).contains(&name.len())
        || !name.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')
    {
        return Err(AuthError::InvalidInput);
    }
    Ok(name)
}
