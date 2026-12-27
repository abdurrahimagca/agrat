use crate::auth::{
    AuthKeys,
    contract::{Enrollment, SignupRequest},
    error::AuthError,
};
use axum::{Json, extract::State};
use sqlx::PgPool;

pub(in crate::auth) async fn start_signup(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<SignupRequest>,
) -> Result<Json<Enrollment>, AuthError> {
    Ok(Json(super::start(&db, &keys, request).await?))
}
