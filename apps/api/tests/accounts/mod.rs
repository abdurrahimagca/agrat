//! Requests checked against the contract, and accounts to send them from.
#![allow(dead_code)]
use agrat_api::{auth::create_invite, router};
use axum::{
    body::{Body, to_bytes},
    http::{HeaderMap, Method, Request, StatusCode},
};
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

use crate::common;

pub const PASSWORD: char = 'a';
pub const RECOVERY: char = 'b';

pub fn key(fill: char) -> String {
    fill.to_string().repeat(64)
}

pub fn kit(fill: char) -> Value {
    json!({"kit_key":key(fill), "answer_key":key(if fill == RECOVERY {'f'} else {'0'})})
}

/// Stands in for an account key locked on the device.
pub fn locked(fill: char) -> String {
    fill.to_string().repeat(120)
}

pub struct Reply {
    pub status: StatusCode,
    pub headers: HeaderMap,
    pub body: Value,
}

pub async fn send(
    db: &PgPool,
    method: Method,
    path: &str,
    headers: &[(&str, &str)],
    body: Option<Value>,
) -> Reply {
    let mut request = Request::builder().method(&method).uri(path);
    for (name, value) in headers {
        request = request.header(*name, *value);
    }
    let body = match body {
        Some(json) => {
            request = request.header("content-type", "application/json");
            Body::from(json.to_string())
        }
        None => Body::empty(),
    };
    let response = router(common::state(db.clone()))
        .oneshot(request.body(body).unwrap())
        .await
        .unwrap();
    assert_eq!(response.headers()["cache-control"], "no-store");
    static SPEC: std::sync::LazyLock<Value> = std::sync::LazyLock::new(|| {
        yaml_serde::from_str(include_str!("../../../../packages/api-spec/openapi.yml")).unwrap()
    });
    let template = if path.starts_with("/auth/sessions/") {
        "/auth/sessions/{id}"
    } else {
        path
    };
    let operation = &SPEC["paths"][template][method.as_str().to_ascii_lowercase()];
    let status = response.status();
    assert!(
        operation["responses"].get(status.as_str()).is_some(),
        "undocumented {method} {template} response {status}"
    );
    let (parts, body) = response.into_parts();
    let bytes = to_bytes(body, usize::MAX).await.unwrap();
    Reply {
        status: parts.status,
        headers: parts.headers,
        body: serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    }
}

pub async fn post(db: &PgPool, path: &str, body: Value) -> Reply {
    send(db, Method::POST, path, &[], Some(body)).await
}

pub async fn get_status(db: &PgPool, path: &str, token: &str) -> StatusCode {
    let bearer = format!("Bearer {token}");
    send(db, Method::GET, path, &[("authorization", &bearer)], None)
        .await
        .status
}

pub fn code(enrollment: &Value) -> String {
    let secret =
        totp_rs::Secret::try_from_base32(enrollment["totp_secret"].as_str().unwrap()).unwrap();
    totp_rs::Builder::new()
        .with_secret(secret)
        .build()
        .unwrap()
        .generate_current()
        .to_string()
}

/// Lets a test use the current code again instead of waiting 30 seconds.
pub async fn forget_used_codes(db: &PgPool) {
    sqlx::query("UPDATE agrat.users SET last_totp_step = 0")
        .execute(db)
        .await
        .unwrap();
}

pub async fn finish(db: &PgPool, enrollment: &Value, password: char, recovery: char) -> Reply {
    finish_with_code(db, enrollment, password, recovery, &code(enrollment)).await
}

pub async fn finish_with_code(
    db: &PgPool,
    enrollment: &Value,
    password: char,
    recovery: char,
    otp: &str,
) -> Reply {
    post(
        db,
        "/auth/enrollment",
        json!({
            "enrollment_token": enrollment["enrollment_token"],
            "totp_code": otp,
            "password_key": key(password),
            "recovery": kit(recovery),
            "locked_keys": {"password": locked(password), "recovery": locked(recovery)},
            "client": "native",
        }),
    )
    .await
}

/// Returns the enrollment, which holds the username and TOTP secret, and a token.
pub async fn sign_up(db: &PgPool) -> (Value, String) {
    let (account, token, _) = sign_up_with_code(db).await;
    (account, token)
}

pub async fn sign_up_with_code(db: &PgPool) -> (Value, String, String) {
    let invite = create_invite(db).await.unwrap();
    let enrollment = post(
        db,
        "/auth/signup",
        json!({ "invite": invite, "username": format!("owl_{}", &invite[..8]) }),
    )
    .await;
    assert_eq!(enrollment.status, StatusCode::OK);
    let otp = code(&enrollment.body);
    let signed_in = finish_with_code(db, &enrollment.body, PASSWORD, RECOVERY, &otp).await;
    assert_eq!(signed_in.status, StatusCode::OK);
    let token = signed_in.body["token"].as_str().unwrap().to_owned();
    (enrollment.body, token, otp)
}
