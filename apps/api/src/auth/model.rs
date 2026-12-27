use uuid::Uuid;

/// The signed-in device. A handler that takes this argument requires a session.
///
/// Native apps send the token in the `Authorization` header. The web app gets it
/// in a cookie that scripts can't read.
pub struct Session {
    pub id: Uuid,
    pub user_id: Uuid,
    pub username: String,
    pub device_id: Uuid,
}
