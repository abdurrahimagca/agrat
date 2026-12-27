use axum::{
    http::{StatusCode, header::RETRY_AFTER},
    response::{IntoResponse, Response},
};

use crate::error::AuthError;

impl IntoResponse for AuthError {
    fn into_response(self) -> Response {
        match self {
            Self::Unauthorized => StatusCode::UNAUTHORIZED.into_response(),
            Self::InvalidInput => StatusCode::BAD_REQUEST.into_response(),
            Self::StaleKey => StatusCode::PRECONDITION_FAILED.into_response(),
            Self::UsernameTaken | Self::RevisionConflict => StatusCode::CONFLICT.into_response(),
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
