//! What the auth endpoints receive and return.
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use super::crypto::LoginKey;

#[derive(Deserialize, ToSchema)]
pub struct SignupRequest {
    pub invite: String,
    pub username: String,
}

#[derive(Deserialize, ToSchema)]
pub struct RecoveryRequest {
    pub username: String,
    pub recovery: RecoveryKeys,
}

/// Both values are derived on the device. Never send the printed key or answer.
#[derive(Deserialize, ToSchema)]
pub struct RecoveryKeys {
    /// Derived from the random kit key alone, to detect reuse.
    pub kit_key: LoginKey,
    /// Derived from the kit key AND the secret answer.
    pub answer_key: LoginKey,
}

#[derive(Deserialize, ToSchema)]
pub struct RotateRecoveryRequest {
    pub password_key: LoginKey,
    pub totp_code: String,
    pub recovery: RecoveryKeys,
}

#[derive(Deserialize, ToSchema)]
pub struct FinishEnrollmentRequest {
    pub enrollment_token: String,
    pub totp_code: String,
    pub password_key: LoginKey,
    /// From a newly made recovery key, also after a recovery.
    pub recovery: RecoveryKeys,
    pub client: Client,
}

#[derive(Deserialize, ToSchema)]
pub struct LoginRequest {
    pub username: String,
    pub password_key: LoginKey,
    pub totp_code: String,
    pub client: Client,
    /// From this device's last sign-in. Only for native clients.
    pub device_token: Option<String>,
}

#[derive(Clone, Copy, PartialEq, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum Client {
    /// Gets the session in a cookie.
    Web,
    /// Gets the session token in the response.
    Native,
}

/// Finish within 15 minutes. Starting again replaces it.
#[derive(Serialize, ToSchema)]
pub struct Enrollment {
    pub enrollment_token: String,
    /// Canonical lowercase username.
    pub username: String,
    /// Base32, for typing into an authenticator app.
    pub totp_secret: String,
    /// The same secret as an `otpauth://` link, for a QR code.
    pub totp_uri: String,
}

#[derive(Serialize, ToSchema)]
pub struct SignedIn {
    pub username: String,
    pub session_id: Uuid,
    /// Only for native clients. Keep it in the system's secure storage.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub token: Option<String>,
    /// Only for native clients. Keep it after signing out and send it with the
    /// next sign-in, so other people's wrong tries can't lock this device out.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub device_token: Option<String>,
}

#[derive(Serialize, ToSchema)]
pub struct CurrentSession {
    pub username: String,
    pub session_id: Uuid,
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct SessionInfo {
    pub id: Uuid,
    pub current: bool,
    /// Unix time in seconds.
    pub created_at: i64,
    /// Unix time in seconds, accurate to a day.
    pub last_used_at: i64,
}
