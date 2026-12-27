use crate::{
    auth::AuthKeys,
    contract::{LoginRequest, SignedIn},
    error::AuthError,
    session::{device_token, signed_in},
};
use axum::{Json, extract::State, http::HeaderMap};
use sqlx::PgPool;

pub(crate) async fn login(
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
