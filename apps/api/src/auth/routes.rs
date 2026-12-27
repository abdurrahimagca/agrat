//! HTTP handlers. The rules live in `login`, `recovery` and `enrollment`, and the
//! queries in `store`.
use axum::{
    Json,
    extract::{Path, State},
    http::{
        HeaderMap, HeaderValue, StatusCode,
        header::{CACHE_CONTROL, SET_COOKIE},
    },
};
use sqlx::PgPool;
use tower_http::set_header::SetResponseHeaderLayer;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use super::{
    cookie,
    crypto::{self, AuthKeys, Purpose},
    device::{self, Device},
    enrollment,
    login::{Authenticated, authenticate},
    recovery,
    session::{self, Session},
    store::{self, Owner, Tx},
    types::*,
};
use crate::{error::ApiError, state::AppState};

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(start_signup))
        .routes(routes!(start_recovery))
        .routes(routes!(rotate_recovery))
        .routes(routes!(finish_enrollment))
        .routes(routes!(login))
        .routes(routes!(logout))
        .routes(routes!(current_session))
        .routes(routes!(list_sessions))
        .routes(routes!(end_session))
        .layer(SetResponseHeaderLayer::overriding(
            CACHE_CONTROL,
            HeaderValue::from_static("no-store"),
        ))
}

/// Start creating an account
#[utoipa::path(post, path = "/auth/signup", request_body = SignupRequest, responses(
    (status = 200, body = Enrollment),
    (status = 400, description = "Invalid username"),
    (status = 409, description = "Username taken"),
    (status = 401, description = "The invite is wrong, used or expired")
))]
async fn start_signup(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<SignupRequest>,
) -> Result<Json<Enrollment>, ApiError> {
    let invite_hash = crypto::hash(request.invite.trim());
    let mut tx = db.begin().await?;
    // Checked first, so usernames can't be looked up without an invite.
    if !store::lock_invite(&mut tx, &invite_hash).await? {
        return Err(ApiError::Unauthorized);
    }
    let username = canonical(&request.username)?;
    if store::username_taken(&mut tx, &username).await? {
        return Err(ApiError::UsernameTaken);
    }
    let started = enrollment::start(&mut tx, &keys, username, Owner::Invite(invite_hash)).await?;
    tx.commit().await?;
    Ok(Json(started))
}

/// Start resetting the password and authenticator
///
/// The old ones keep working until the enrollment is finished.
#[utoipa::path(post, path = "/auth/recovery", request_body = RecoveryRequest, responses(
    (status = 200, body = Enrollment),
    (status = 401, description = "Invalid recovery credentials"),
    (status = 429, description = "Wait for Retry-After")
))]
async fn start_recovery(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<RecoveryRequest>,
) -> Result<Json<Enrollment>, ApiError> {
    let username = canonical(&request.username)?;
    let (mut tx, user) = recovery::authenticate(&db, &keys, &username, &request.recovery).await?;
    let started = enrollment::start(&mut tx, &keys, username, Owner::User(user.id)).await?;
    tx.commit().await?;
    Ok(Json(started))
}

/// Replace the kit and invalidate any unfinished recovery.
#[utoipa::path(post, path = "/auth/recovery/rotate", request_body = RotateRecoveryRequest, responses(
    (status = 204, description = "Kit replaced"),
    (status = 400, description = "Generate a fresh kit"),
    (status = 401, description = "Sign in and provide a password and unused code"),
    (status = 429, description = "Wait for Retry-After")
))]
async fn rotate_recovery(
    session: Session,
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<RotateRecoveryRequest>,
) -> Result<StatusCode, ApiError> {
    let username = &session.username;
    let Authenticated {
        mut tx, user_id, ..
    } = authenticate(
        &db,
        &keys,
        username,
        &request.password_key,
        &request.totp_code,
        Some(session.device_id),
    )
    .await?;
    let kit = keys.verifier(Purpose::Kit, username, &request.recovery.kit_key);
    let answer = keys.verifier(Purpose::Recovery, username, &request.recovery.answer_key);
    if !store::replace_kit(&mut tx, user_id, &kit, &answer).await? {
        return Err(ApiError::InvalidInput);
    }
    store::cancel_recovery(&mut tx, user_id).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Finish a signup or recovery and sign in
///
/// A recovery signs out every other device.
#[utoipa::path(post, path = "/auth/enrollment", request_body = FinishEnrollmentRequest, responses(
    (status = 200, body = SignedIn),
    (status = 400, description = "Generate a fresh recovery kit"),
    (status = 409, description = "Username taken"),
    (status = 401, description = "The code is wrong or the enrollment expired")
))]
async fn finish_enrollment(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    Json(request): Json<FinishEnrollmentRequest>,
) -> Result<(HeaderMap, Json<SignedIn>), ApiError> {
    let mut tx = db.begin().await?;
    let (user_id, username) = enrollment::finish(&mut tx, &keys, &request).await?;
    let device = device::create(&mut tx, user_id).await?;
    sign_in(tx, user_id, username, device, request.client).await
}

/// Sign in on a device
#[utoipa::path(post, path = "/auth/login", request_body = LoginRequest, responses(
    (status = 200, body = SignedIn),
    (status = 401, description = "The username, password or code is wrong, or the code was already used"),
    (status = 429, description = "Too many wrong tries. Wait for the seconds in Retry-After")
))]
async fn login(
    State(db): State<PgPool>,
    State(keys): State<AuthKeys>,
    headers: HeaderMap,
    Json(request): Json<LoginRequest>,
) -> Result<(HeaderMap, Json<SignedIn>), ApiError> {
    let username = canonical(&request.username)?;
    let token = request
        .device_token
        .or_else(|| cookie::read(&headers, cookie::DEVICE).map(str::to_owned));
    let known = match token {
        Some(token) => device::find(&db, token).await?,
        None => None,
    };
    let Authenticated {
        mut tx,
        user_id,
        device_id,
    } = authenticate(
        &db,
        &keys,
        &username,
        &request.password_key,
        &request.totp_code,
        known.as_ref().map(|device| device.id),
    )
    .await?;
    let device = match known.filter(|_| device_id.is_some()) {
        Some(device) => device,
        None => device::create(&mut tx, user_id).await?,
    };
    sign_in(tx, user_id, username, device, request.client).await
}

/// Sign out on this device
///
/// It stays known, so its next sign-in has its own limit on wrong tries.
#[utoipa::path(post, path = "/auth/logout", responses(
    (status = 204, description = "Signed out"),
    (status = 401, description = "Not signed in")
))]
async fn logout(
    session: Session,
    State(db): State<PgPool>,
) -> Result<(StatusCode, HeaderMap), ApiError> {
    session::end(&db, session.id).await?;
    let headers = HeaderMap::from_iter([(SET_COOKIE, cookie::expire(cookie::SESSION))]);
    Ok((StatusCode::NO_CONTENT, headers))
}

/// Who is signed in
#[utoipa::path(get, path = "/auth/session", responses(
    (status = 200, body = CurrentSession),
    (status = 401, description = "Not signed in")
))]
async fn current_session(session: Session) -> Json<CurrentSession> {
    Json(CurrentSession {
        username: session.username,
        session_id: session.id,
    })
}

/// Every signed-in device
#[utoipa::path(get, path = "/auth/sessions", responses(
    (status = 200, body = [SessionInfo]),
    (status = 401, description = "Not signed in")
))]
async fn list_sessions(
    session: Session,
    State(db): State<PgPool>,
) -> Result<Json<Vec<SessionInfo>>, ApiError> {
    Ok(Json(session::list(&db, &session).await?))
}

/// Sign out another device and forget it
#[utoipa::path(delete, path = "/auth/sessions/{id}", params(("id" = Uuid, Path)), responses(
    (status = 204, description = "Signed out"),
    (status = 401, description = "Not signed in"),
    (status = 404, description = "This account has no such session")
))]
async fn end_session(
    session: Session,
    State(db): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if device::forget(&db, session.user_id, id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// Usernames are 3 to 32 ASCII letters, digits or underscores, in lowercase.
fn canonical(name: &str) -> Result<String, ApiError> {
    let name = name.trim().to_ascii_lowercase();
    if !(3..=32).contains(&name.len())
        || !name.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')
    {
        return Err(ApiError::InvalidInput);
    }
    Ok(name)
}

async fn sign_in(
    mut tx: Tx,
    user_id: Uuid,
    username: String,
    device: Device,
    client: Client,
) -> Result<(HeaderMap, Json<SignedIn>), ApiError> {
    let (session_id, token) = session::create(&mut tx, user_id, device.id).await?;
    tx.commit().await?;
    let mut headers = HeaderMap::new();
    if client == Client::Web {
        headers.append(SET_COOKIE, cookie::set(cookie::SESSION, &token));
        headers.append(SET_COOKIE, cookie::set(cookie::DEVICE, &device.token));
    }
    let native = client == Client::Native;
    let signed_in = SignedIn {
        username,
        session_id,
        token: native.then_some(token),
        device_token: native.then_some(device.token),
    };
    Ok((headers, Json(signed_in)))
}
