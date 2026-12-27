use crate::auth::session::api::{device_token, signed_in};
use crate::auth::{
    AuthKeys,
    contract::{LoginRequest, SignedIn},
    error::AuthError,
};
use axum::{Json, extract::State, http::HeaderMap};
use sqlx::PgPool;

pub(in crate::auth) async fn login(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    headers: HeaderMap,
    Json(request): Json<LoginRequest>,
) -> Result<(HeaderMap, Json<SignedIn>), AuthError> {
    let client = request.client;
    let device = device_token(&headers);
    Ok(signed_in(
        super::sign_in(&db, &keys, request, device).await?,
        client,
    ))
}
