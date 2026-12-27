use axum::{
    http::{StatusCode, header::RETRY_AFTER},
    response::{IntoResponse, Response},
};

pub enum ApiError {
    /// Deliberately doesn't say which credential was wrong.
    Unauthorized,
    NotFound,
    InvalidInput,
    UsernameTaken,
    TooManyAttempts {
        retry_after_seconds: i64,
    },
    Internal,
}

impl From<sqlx::Error> for ApiError {
    fn from(error: sqlx::Error) -> Self {
        eprintln!("Database error: {error}");
        Self::Internal
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            Self::Unauthorized => StatusCode::UNAUTHORIZED.into_response(),
            Self::InvalidInput => StatusCode::BAD_REQUEST.into_response(),
            Self::UsernameTaken => StatusCode::CONFLICT.into_response(),
            Self::NotFound => StatusCode::NOT_FOUND.into_response(),
            Self::TooManyAttempts {
                retry_after_seconds,
            } => (
                StatusCode::TOO_MANY_REQUESTS,
                [(RETRY_AFTER, retry_after_seconds.to_string())],
            )
                .into_response(),
            Self::Internal => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
        }
    }
}
