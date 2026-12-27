use crate::auth::session::api::signed_in;
use crate::auth::{
    AuthKeys,
    contract::{FinishEnrollmentRequest, SignedIn},
    error::AuthError,
};
use axum::{Json, extract::State, http::HeaderMap};
use sqlx::PgPool;

pub(in crate::auth) async fn finish_enrollment(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<FinishEnrollmentRequest>,
) -> Result<(HeaderMap, Json<SignedIn>), AuthError> {
    let client = request.client;
    Ok(signed_in(super::finish(&db, &keys, request).await?, client))
}
