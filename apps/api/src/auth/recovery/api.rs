use crate::auth::Session;
use crate::auth::{
    AuthKeys,
    contract::{Enrollment, RecoveryRequest, RotateRecoveryRequest},
    error::AuthError,
};
use axum::{Json, extract::State, http::StatusCode};
use sqlx::PgPool;

pub(in crate::auth) async fn start_recovery(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<RecoveryRequest>,
) -> Result<Json<Enrollment>, AuthError> {
    Ok(Json(super::start(&db, &keys, request).await?))
}

pub(in crate::auth) async fn rotate_recovery(
    session: Session,
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<RotateRecoveryRequest>,
) -> Result<StatusCode, AuthError> {
    super::rotate(&db, &keys, &session, request).await?;
    Ok(StatusCode::NO_CONTENT)
}
