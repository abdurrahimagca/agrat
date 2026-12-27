mod common;

use agrat_api::router;
use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

#[tokio::test]
async fn protected_operations_reject_anonymous_requests_before_reading_the_body() {
    let db = PgPool::connect_lazy("postgres://localhost/agrat").unwrap();
    db.close().await;
    let app = router(common::state(db));
    let spec: Value =
        yaml_serde::from_str(include_str!("../../../packages/api-spec/openapi.yml")).unwrap();
    let mut checked = 0;
    for (path, methods) in spec["paths"].as_object().unwrap() {
        for (method, op) in methods.as_object().unwrap() {
            if op.get("security").is_none() {
                continue;
            }
            let request = Request::builder()
                .method(method.to_uppercase().as_str())
                .uri(path.replace("{id}", &uuid::Uuid::nil().to_string()))
                .body(Body::empty())
                .unwrap();
            let response = app.clone().oneshot(request).await.unwrap();
            assert_eq!(
                response.status(),
                StatusCode::UNAUTHORIZED,
                "{method} {path}"
            );
            checked += 1;
        }
    }
    assert!(checked > 0);
}

#[tokio::test]
async fn every_operation_in_the_contract_has_a_route() {
    let db = PgPool::connect_lazy("postgres://localhost/agrat").unwrap();
    db.close().await;
    let app = router(common::state(db));
    let spec: Value =
        yaml_serde::from_str(include_str!("../../../packages/api-spec/openapi.yml")).unwrap();
    for (path, methods) in spec["paths"].as_object().unwrap() {
        for method in methods.as_object().unwrap().keys() {
            let request = Request::builder()
                .method(method.to_uppercase().as_str())
                .uri(path.replace("{id}", &uuid::Uuid::nil().to_string()))
                .body(Body::empty())
                .unwrap();
            let status = app.clone().oneshot(request).await.unwrap().status();
            assert!(
                status != StatusCode::NOT_FOUND && status != StatusCode::METHOD_NOT_ALLOWED,
                "{method} {path} has no route"
            );
        }
    }
}

#[tokio::test]
async fn generated_login_request_rejects_malformed_keys_before_database_access() {
    let db = PgPool::connect_lazy("postgres://localhost/agrat").unwrap();
    db.close().await;
    let app = router(common::state(db));
    for key in ["a".repeat(63), "F".repeat(64), "g".repeat(64)] {
        let body = json!({"username":"owl","client":"web","password_key":key,"totp_code":"123456"});
        let request = Request::post("/auth/login")
            .header("content-type", "application/json")
            .body(Body::from(body.to_string()))
            .unwrap();
        let response = app.clone().oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
    }
}
