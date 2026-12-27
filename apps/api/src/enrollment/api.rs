use crate::{
    auth::AuthKeys,
    contract::{FinishEnrollmentRequest, SignedIn},
    error::AuthError,
    session::signed_in,
};
use axum::{Json, extract::State, http::HeaderMap};
use sqlx::PgPool;

pub(crate) async fn finish_enrollment(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<FinishEnrollmentRequest>,
) -> Result<(HeaderMap, Json<SignedIn>), AuthError> {
    let client = request.client;
    Ok(signed_in(super::finish(&db, &keys, request).await?, client))
}
