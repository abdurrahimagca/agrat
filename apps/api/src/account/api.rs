use crate::{
    auth::AuthKeys,
    contract::{ChangePasswordRequest, DeleteAccountRequest},
    error::AuthError,
    session::{self, Session},
};
use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode},
};
use sqlx::PgPool;

pub(crate) async fn change_password(
    session: Session,
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<ChangePasswordRequest>,
) -> Result<StatusCode, AuthError> {
    super::change(&db, &keys, &session, request).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub(crate) async fn delete_account(
    session: Session,
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    State(storage): State<crate::storage::Storage>,
    Json(request): Json<DeleteAccountRequest>,
) -> Result<(StatusCode, HeaderMap), AuthError> {
    super::delete(&db, &storage, &keys, &session, request).await?;
    Ok((StatusCode::NO_CONTENT, session::expired_cookies()))
}
