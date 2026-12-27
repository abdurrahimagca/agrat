use super::{AuthError, Session, cookie, service};
use axum::{
    extract::{FromRef, FromRequestParts},
    http::{HeaderMap, Method, header::AUTHORIZATION, request::Parts},
};
use sqlx::PgPool;

impl<S> FromRequestParts<S> for Session
where
    PgPool: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AuthError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, AuthError> {
        let token = token(&parts.method, &parts.headers).ok_or(AuthError::Unauthorized)?;
        service::session::authenticate(&PgPool::from_ref(state), token).await
    }
}

fn token<'a>(method: &Method, headers: &'a HeaderMap) -> Option<&'a str> {
    if let Some(value) = headers.get(AUTHORIZATION) {
        return value.to_str().ok()?.strip_prefix("Bearer ");
    }
    // SameSite still lets sibling subdomains send the cookie, and uploaded HTML
    // files may run on one.
    let same_origin = headers
        .get("sec-fetch-site")
        .is_some_and(|site| site == "same-origin");
    if !method.is_safe() && !same_origin {
        return None;
    }
    cookie::read(headers, cookie::SESSION)
}
