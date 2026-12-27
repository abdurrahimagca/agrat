mod common;

use agrat_api::{auth::create_invite, router};
use axum::{
    body::{Body, to_bytes},
    http::{HeaderMap, Method, Request, StatusCode},
};
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

const PASSWORD: char = 'a';
const RECOVERY: char = 'b';

fn key(fill: char) -> String {
    fill.to_string().repeat(64)
}

fn kit(fill: char) -> Value {
    json!({"kit_key":key(fill), "answer_key":key(if fill == RECOVERY {'f'} else {'0'})})
}

/// Stands in for an account key locked on the device.
fn locked(fill: char) -> String {
    fill.to_string().repeat(120)
}

struct Reply {
    status: StatusCode,
    headers: HeaderMap,
    body: Value,
}

async fn send(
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
        yaml_serde::from_str(include_str!("../../../packages/api-spec/openapi.yml")).unwrap()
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

async fn post(db: &PgPool, path: &str, body: Value) -> Reply {
    send(db, Method::POST, path, &[], Some(body)).await
}

async fn get_status(db: &PgPool, path: &str, token: &str) -> StatusCode {
    let bearer = format!("Bearer {token}");
    send(db, Method::GET, path, &[("authorization", &bearer)], None)
        .await
        .status
}

fn code(enrollment: &Value) -> String {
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
async fn forget_used_codes(db: &PgPool) {
    sqlx::query("UPDATE agrat.users SET last_totp_step = 0")
        .execute(db)
        .await
        .unwrap();
}

async fn finish(db: &PgPool, enrollment: &Value, password: char, recovery: char) -> Reply {
    finish_with_code(db, enrollment, password, recovery, &code(enrollment)).await
}

async fn finish_with_code(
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
async fn sign_up(db: &PgPool) -> (Value, String) {
    let (account, token, _) = sign_up_with_code(db).await;
    (account, token)
}

async fn sign_up_with_code(db: &PgPool) -> (Value, String, String) {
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

async fn login(db: &PgPool, account: &Value, password: char, code: &str, client: &str) -> Reply {
    post(
        db,
        "/auth/login",
        json!({
            "username": account["username"],
            "password_key": key(password),
            "totp_code": code,
            "client": client,
        }),
    )
    .await
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn signup_needs_an_unused_invite_and_a_valid_code(db: PgPool) {
    let wrong = post(
        &db,
        "/auth/signup",
        json!({ "invite": "wrong", "username":"owl" }),
    )
    .await;
    assert_eq!(wrong.status, StatusCode::UNAUTHORIZED);

    let invite = json!({ "username":"owl", "invite": create_invite(&db).await.unwrap() });
    let replaced = post(&db, "/auth/signup", invite.clone()).await.body;
    let enrollment = post(&db, "/auth/signup", invite.clone()).await.body;
    let reply = finish(&db, &replaced, PASSWORD, RECOVERY).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);

    let mut wrong_secret = enrollment.clone();
    wrong_secret["totp_secret"] = replaced["totp_secret"].clone();
    let reply = finish(&db, &wrong_secret, PASSWORD, RECOVERY).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    let users: i64 = sqlx::query_scalar("SELECT count(*) FROM agrat.users")
        .fetch_one(&db)
        .await
        .unwrap();
    assert_eq!(users, 0);

    // A mistyped code doesn't cost the invite.
    let reply = finish(&db, &enrollment, PASSWORD, RECOVERY).await;
    assert_eq!(reply.status, StatusCode::OK);
    let reply = finish(&db, &enrollment, PASSWORD, RECOVERY).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    let reused = post(&db, "/auth/signup", invite).await;
    assert_eq!(reused.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn login_needs_the_password_and_an_unused_code(db: PgPool) {
    let (account, _, otp) = sign_up_with_code(&db).await;
    let used = login(&db, &account, PASSWORD, &otp, "native").await;
    assert_eq!(used.status, StatusCode::UNAUTHORIZED);

    forget_used_codes(&db).await;
    let wrong_password = login(&db, &account, 'c', &code(&account), "native").await;
    assert_eq!(wrong_password.status, StatusCode::UNAUTHORIZED);
    let no_code = login(&db, &account, PASSWORD, "", "native").await;
    assert_eq!(no_code.status, StatusCode::UNAUTHORIZED);

    let otp = code(&account);
    let ok = login(&db, &account, PASSWORD, &otp, "native").await;
    assert_eq!(ok.status, StatusCode::OK);
    let token = ok.body["token"].as_str().unwrap();
    assert_eq!(
        get_status(&db, "/auth/session", token).await,
        StatusCode::OK
    );
    let again = login(&db, &account, PASSWORD, &otp, "native").await;
    assert_eq!(again.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn repeated_wrong_logins_lock_the_account(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    forget_used_codes(&db).await;
    for _ in 0..5 {
        let reply = login(&db, &account, 'c', "000000", "native").await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    }
    let locked = login(&db, &account, PASSWORD, &code(&account), "native").await;
    assert_eq!(locked.status, StatusCode::TOO_MANY_REQUESTS);
    let wait: i64 = locked.headers["retry-after"]
        .to_str()
        .unwrap()
        .parse()
        .unwrap();
    assert!((1..=60).contains(&wait));

    sqlx::query("UPDATE agrat.login_attempts SET locked_until = now()")
        .execute(&db)
        .await
        .unwrap();
    let ok = login(&db, &account, PASSWORD, &code(&account), "native").await;
    assert_eq!(ok.status, StatusCode::OK);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn the_locked_account_key_follows_the_password_and_kit(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    assert!(account.get("locked_account_key").is_none());
    sqlx::query("UPDATE agrat.users SET account_key_version = 7")
        .execute(&db)
        .await
        .unwrap();
    let recover_with = |fill| post(&db, "/auth/recovery", recover(&account, kit(fill)));

    let signed_in = login_from(&db, &account, PASSWORD, "").await;
    assert_eq!(signed_in.body["account_key_version"], 7);
    assert_eq!(signed_in.body["locked_account_key"], locked(PASSWORD));
    let started = recover_with(RECOVERY).await;
    assert_eq!(started.body["locked_account_key"], locked(RECOVERY));

    // A new kit changes only its own copy.
    forget_used_codes(&db).await;
    let bearer = format!("Bearer {}", signed_in.body["token"].as_str().unwrap());
    let headers = [("authorization", bearer.as_str())];
    let body = json!({
        "password_key": key(PASSWORD),
        "totp_code": code(&account),
        "recovery": kit('e'),
        "locked_account_key": locked('e'),
    });
    let path = "/auth/recovery/rotate";
    let reply = send(&db, Method::POST, path, &headers, Some(body)).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    let signed_in = login_from(&db, &account, PASSWORD, "").await;
    assert_eq!(signed_in.body["locked_account_key"], locked(PASSWORD));

    // A recovery changes both.
    let started = recover_with('e').await;
    assert_eq!(started.body["locked_account_key"], locked('e'));
    let recovered = finish(&db, &started.body, 'd', 'c').await;
    assert_eq!(recovered.body["account_key_version"], 7);
    assert_eq!(recovered.body["locked_account_key"], locked('d'));
    let signed_in = login_from(&db, &started.body, 'd', "").await;
    assert_eq!(signed_in.body["locked_account_key"], locked('d'));
    let again = recover_with('c').await;
    assert_eq!(again.body["locked_account_key"], locked('c'));
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn wrong_logins_look_the_same_for_names_without_an_account(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    let nobody = json!({ "username": "nobody" });
    for round in 0..3 {
        let mut seen = Vec::new();
        for name in [&account, &nobody] {
            let mut replies = Vec::new();
            for _ in 0..7 {
                let reply = login(&db, name, 'c', "000000", "native").await;
                let locked = reply.headers.contains_key("retry-after");
                replies.push((reply.status, locked, reply.body));
            }
            seen.push(replies);
        }
        assert_eq!(seen[0], seen[1], "round {round}");
        assert_eq!(seen[0][6].0, StatusCode::TOO_MANY_REQUESTS);
        // First only the lock runs out, then the whole count.
        let age = ["1 hour", "1 day"][round.min(1)];
        sqlx::query(&format!(
            "UPDATE agrat.login_attempts
             SET locked_until = now(), last_failed_at = now() - interval '{age}'"
        ))
        .execute(&db)
        .await
        .unwrap();
    }

    // A wrong login for any name removes the old ones.
    login(&db, &json!({ "username": "someone" }), 'c', "", "native").await;
    let names: i64 = sqlx::query_scalar("SELECT count(*) FROM agrat.login_attempts")
        .fetch_one(&db)
        .await
        .unwrap();
    assert_eq!(names, 1);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn parallel_tries_for_a_name_without_an_account_all_count(db: PgPool) {
    let nobody = json!({ "username": "nobody" });
    let attempt = || login(&db, &nobody, 'c', "000000", "native");
    let replies = tokio::join!(
        attempt(),
        attempt(),
        attempt(),
        attempt(),
        attempt(),
        attempt(),
        attempt(),
        attempt()
    );
    let replies: [Reply; 8] = replies.into();
    let locked = replies
        .iter()
        .filter(|r| r.status == StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(locked.count(), 3);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn signing_in_again_replaces_the_devices_session(db: PgPool) {
    let (account, elsewhere) = sign_up(&db).await;
    let (device, first) = known_device(&db, &account).await;
    let again = login_from(&db, &account, PASSWORD, &device).await;
    assert_eq!(again.status, StatusCode::OK);
    let second = again.body["token"].as_str().unwrap();

    for (token, status) in [
        (first.as_str(), StatusCode::UNAUTHORIZED),
        (second, StatusCode::OK),
        (elsewhere.as_str(), StatusCode::OK),
    ] {
        assert_eq!(get_status(&db, "/auth/session", token).await, status);
    }
    let bearer = format!("Bearer {second}");
    let headers = [("authorization", bearer.as_str())];
    let list = send(&db, Method::GET, "/auth/sessions", &headers, None).await;
    assert_eq!(list.body.as_array().unwrap().len(), 2);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn recovery_replaces_every_credential_and_session(db: PgPool) {
    let (account, old_token) = sign_up(&db).await;
    let recover = |fill| json!({ "username": account["username"], "recovery": kit(fill) });
    let wrong = post(&db, "/auth/recovery", recover(PASSWORD)).await;
    assert_eq!(wrong.status, StatusCode::UNAUTHORIZED);

    let enrollment = post(&db, "/auth/recovery", recover(RECOVERY)).await.body;
    assert_eq!(enrollment["username"], account["username"]);
    assert_eq!(
        get_status(&db, "/auth/session", &old_token).await,
        StatusCode::OK
    );

    let reply = finish(&db, &enrollment, 'd', 'e').await;
    assert_eq!(reply.status, StatusCode::OK);
    let token = reply.body["token"].as_str().unwrap();
    assert_eq!(
        get_status(&db, "/auth/session", token).await,
        StatusCode::OK
    );
    assert_eq!(
        get_status(&db, "/auth/session", &old_token).await,
        StatusCode::UNAUTHORIZED
    );
    let old_kit = post(&db, "/auth/recovery", recover(RECOVERY)).await;
    assert_eq!(old_kit.status, StatusCode::UNAUTHORIZED);

    forget_used_codes(&db).await;
    let old_password = login(&db, &enrollment, PASSWORD, &code(&enrollment), "native").await;
    assert_eq!(old_password.status, StatusCode::UNAUTHORIZED);
    let old_app = login(&db, &enrollment, 'd', &code(&account), "native").await;
    assert_eq!(old_app.status, StatusCode::UNAUTHORIZED);
    let ok = login(&db, &enrollment, 'd', &code(&enrollment), "native").await;
    assert_eq!(ok.status, StatusCode::OK);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn sessions_can_be_ended_only_by_their_own_account(db: PgPool) {
    let (account, first) = sign_up(&db).await;
    let (_, stranger) = sign_up(&db).await;
    forget_used_codes(&db).await;
    let second = login(&db, &account, PASSWORD, &code(&account), "native").await;
    let path = format!(
        "/auth/sessions/{}",
        second.body["session_id"].as_str().unwrap()
    );
    let second = second.body["token"].as_str().unwrap();

    let bearer = format!("Bearer {first}");
    let headers = [("authorization", bearer.as_str())];
    let list = send(&db, Method::GET, "/auth/sessions", &headers, None).await;
    let list = list.body.as_array().unwrap().clone();
    assert_eq!(list.len(), 2);
    assert_eq!(list.iter().filter(|s| s["current"] == true).count(), 1);

    let bearer = format!("Bearer {stranger}");
    let reply = send(
        &db,
        Method::DELETE,
        &path,
        &[("authorization", &bearer)],
        None,
    )
    .await;
    assert_eq!(reply.status, StatusCode::NOT_FOUND);
    let reply = send(&db, Method::DELETE, &path, &headers, None).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    assert_eq!(
        get_status(&db, "/auth/session", second).await,
        StatusCode::UNAUTHORIZED
    );

    sqlx::query("UPDATE agrat.sessions SET last_used_at = now() - interval '91 days'")
        .execute(&db)
        .await
        .unwrap();
    assert_eq!(
        get_status(&db, "/auth/session", &first).await,
        StatusCode::UNAUTHORIZED
    );
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn web_sessions_use_a_same_origin_cookie(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    forget_used_codes(&db).await;
    let reply = login(&db, &account, PASSWORD, &code(&account), "web").await;
    assert!(reply.body.get("token").is_none());
    let set_cookie = reply.headers["set-cookie"].to_str().unwrap();
    for attribute in ["Secure", "HttpOnly", "SameSite=Strict", "Path=/"] {
        assert!(set_cookie.contains(attribute));
    }
    let cookie = format!("theme=dark; {}", set_cookie.split(';').next().unwrap());
    let cookie = ("cookie", cookie.as_str());

    let reply = send(&db, Method::GET, "/auth/session", &[cookie], None).await;
    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["account_key_version"], 1);
    for site in ["same-site", "cross-site"] {
        let headers = [cookie, ("sec-fetch-site", site)];
        let reply = send(&db, Method::POST, "/auth/logout", &headers, None).await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    }
    let headers = [cookie, ("sec-fetch-site", "same-origin")];
    let reply = send(&db, Method::POST, "/auth/logout", &headers, None).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    let reply = send(&db, Method::GET, "/auth/session", &[cookie], None).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn secrets_are_not_stored_readable(db: PgPool) {
    let (account, token) = sign_up(&db).await;
    let secret =
        totp_rs::Secret::try_from_base32(account["totp_secret"].as_str().unwrap()).unwrap();
    let (password, recovery, totp): (Vec<u8>, Vec<u8>, Vec<u8>) =
        sqlx::query_as("SELECT password_verifier, recovery_verifier, totp_secret FROM agrat.users")
            .fetch_one(&db)
            .await
            .unwrap();
    assert_ne!(password, [0xaa; 32]);
    assert_ne!(recovery, [0xbb; 32]);
    assert!(!totp.windows(20).any(|part| part == secret.as_bytes()));
    let hash: Vec<u8> = sqlx::query_scalar("SELECT token_hash FROM agrat.sessions")
        .fetch_one(&db)
        .await
        .unwrap();
    assert_ne!(hash, token.as_bytes());

    // A copy of the database must not be enough to test passwords against these.
    let (by_password, by_kit): (Vec<u8>, Vec<u8>) =
        sqlx::query_as("SELECT password_locked_key, recovery_locked_key FROM agrat.users")
            .fetch_one(&db)
            .await
            .unwrap();
    assert!(!by_password.windows(8).any(|part| part == [0xaa; 8]));
    assert!(!by_kit.windows(8).any(|part| part == [0xbb; 8]));
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn names_are_validated_and_unique_even_for_parallel_enrollments(db: PgPool) {
    let first = create_invite(&db).await.unwrap();
    let second = create_invite(&db).await.unwrap();
    let signup = |invite: &str, username: &str| json!({"invite":invite,"username":username});
    for invalid in ["a", "name@example.com", "john doe", "🦉", &"x".repeat(33)] {
        assert_eq!(
            post(&db, "/auth/signup", signup(&first, invalid))
                .await
                .status,
            StatusCode::BAD_REQUEST
        );
    }
    let a = post(&db, "/auth/signup", signup(&first, " Night_Owl "))
        .await
        .body;
    let b = post(&db, "/auth/signup", signup(&second, "night_owl"))
        .await
        .body;
    assert_eq!(a["username"], "night_owl");
    assert_eq!(
        finish(&db, &a, PASSWORD, RECOVERY).await.status,
        StatusCode::OK
    );
    assert_eq!(
        finish(&db, &b, PASSWORD, RECOVERY).await.status,
        StatusCode::CONFLICT
    );
    assert_eq!(
        post(&db, "/auth/signup", signup(&second, "NIGHT_OWL"))
            .await
            .status,
        StatusCode::CONFLICT
    );
    assert_eq!(
        post(&db, "/auth/signup", signup(&second, "owl2"))
            .await
            .status,
        StatusCode::OK
    );
}

fn recover(account: &Value, recovery: Value) -> Value {
    json!({"username":account["username"], "recovery":recovery})
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn stolen_kit_requires_answer_and_recovery_has_its_own_cooldown(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    let mut stolen = kit(RECOVERY);
    stolen.as_object_mut().unwrap().remove("answer_key");
    assert_eq!(
        post(&db, "/auth/recovery", recover(&account, stolen.clone()))
            .await
            .status,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    stolen["answer_key"] = json!(key('0'));
    for _ in 0..5 {
        assert_eq!(
            post(&db, "/auth/recovery", recover(&account, stolen.clone()))
                .await
                .status,
            StatusCode::UNAUTHORIZED
        );
    }
    assert_eq!(
        post(&db, "/auth/recovery", recover(&account, kit(RECOVERY)))
            .await
            .status,
        StatusCode::TOO_MANY_REQUESTS
    );
    forget_used_codes(&db).await;
    assert_eq!(
        login(&db, &account, PASSWORD, &code(&account), "native")
            .await
            .status,
        StatusCode::OK
    );
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn recovery_requires_a_new_kit(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    let pending = post(&db, "/auth/recovery", recover(&account, kit(RECOVERY)))
        .await
        .body;
    assert_eq!(
        finish(&db, &pending, 'd', RECOVERY).await.status,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(finish(&db, &pending, 'd', 'e').await.status, StatusCode::OK);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn strangers_without_the_kit_cannot_lock_recovery(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    for _ in 0..10 {
        let guess = post(&db, "/auth/recovery", recover(&account, kit('c'))).await;
        assert_eq!(guess.status, StatusCode::UNAUTHORIZED);
    }
    let owner = post(&db, "/auth/recovery", recover(&account, kit(RECOVERY))).await;
    assert_eq!(owner.status, StatusCode::OK);

    // While a stolen kit has recovery locked, a stranger can't tell.
    sqlx::query("UPDATE agrat.users SET recovery_locked_until = now() + interval '1 hour'")
        .execute(&db)
        .await
        .unwrap();
    let guess = post(&db, "/auth/recovery", recover(&account, kit('c'))).await;
    assert_eq!(guess.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn rotation_requires_reauthentication_and_cancels_pending_recovery(db: PgPool) {
    let (account, token) = sign_up(&db).await;
    let request = |fill| recover(&account, kit(fill));
    let pending = post(&db, "/auth/recovery", request(RECOVERY)).await.body;
    let bearer = format!("Bearer {token}");
    let headers = [("authorization", bearer.as_str())];
    let path = "/auth/recovery/rotate";
    let body = |password, fill, otp: &str| json!({"password_key":key(password),"totp_code":otp,"recovery":kit(fill),"locked_account_key":locked(fill)});
    forget_used_codes(&db).await;
    let otp = code(&account);
    let valid = body(PASSWORD, 'e', &otp);
    assert_eq!(
        post(&db, path, valid.clone()).await.status,
        StatusCode::UNAUTHORIZED
    );
    let rotate = |data| send(&db, Method::POST, path, &headers, Some(data));
    assert_eq!(
        rotate(body('c', 'e', &otp)).await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        rotate(body(PASSWORD, 'e', "")).await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        rotate(body(PASSWORD, RECOVERY, &otp)).await.status,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(rotate(valid.clone()).await.status, StatusCode::NO_CONTENT);
    assert_eq!(rotate(valid).await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(
        finish(&db, &pending, 'd', 'c').await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        post(&db, "/auth/recovery", request(RECOVERY)).await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        post(&db, "/auth/recovery", request('e')).await.status,
        StatusCode::OK
    );
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn concurrent_login_cannot_survive_recovery(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    let pending = post(&db, "/auth/recovery", recover(&account, kit(RECOVERY)))
        .await
        .body;
    forget_used_codes(&db).await;
    let otp = code(&account);
    let (old, new) = tokio::join!(
        login(&db, &account, PASSWORD, &otp, "native"),
        finish(&db, &pending, 'd', 'e')
    );
    assert_eq!(new.status, StatusCode::OK);
    if old.status == StatusCode::OK {
        let token = old.body["token"].as_str().unwrap();
        assert_eq!(
            get_status(&db, "/auth/session", token).await,
            StatusCode::UNAUTHORIZED
        );
    } else {
        assert_eq!(old.status, StatusCode::UNAUTHORIZED);
    }
    let sessions: i64 = sqlx::query_scalar("SELECT count(*) FROM agrat.sessions")
        .fetch_one(&db)
        .await
        .unwrap();
    assert_eq!(sessions, 1);
}

async fn login_from(db: &PgPool, account: &Value, password: char, device: &str) -> Reply {
    forget_used_codes(db).await;
    post(
        db,
        "/auth/login",
        json!({
            "username": account["username"],
            "password_key": key(password),
            "totp_code": code(account),
            "client": "native",
            "device_token": device,
        }),
    )
    .await
}

async fn known_device(db: &PgPool, account: &Value) -> (String, String) {
    let reply = login_from(db, account, PASSWORD, "").await;
    assert_eq!(reply.status, StatusCode::OK);
    let text = |field: &str| reply.body[field].as_str().unwrap().to_owned();
    (text("device_token"), text("token"))
}

/// What a stranger who knows only the username can do.
async fn lock_account(db: &PgPool, account: &Value) {
    for _ in 0..5 {
        let reply = login_from(db, account, 'c', "").await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    }
    let reply = login_from(db, account, PASSWORD, "").await;
    assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn strangers_cannot_lock_out_a_known_device(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    let (other_account, _) = sign_up(&db).await;
    let (device, _) = known_device(&db, &account).await;
    let (other_device, _) = known_device(&db, &other_account).await;
    lock_account(&db, &account).await;

    let reply = login_from(&db, &account, PASSWORD, &device).await;
    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["device_token"], device);
    let token = reply.body["token"].as_str().unwrap();
    // It doesn't unlock the account for others, and only works on its own account.
    for unknown in ["", other_device.as_str()] {
        let reply = login_from(&db, &account, PASSWORD, unknown).await;
        assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
    }

    // The kit can still be replaced too.
    forget_used_codes(&db).await;
    let bearer = format!("Bearer {token}");
    let body = json!({
        "password_key": key(PASSWORD),
        "totp_code": code(&account),
        "recovery": kit('e'),
        "locked_account_key": locked('e'),
    });
    let headers = [("authorization", bearer.as_str())];
    let path = "/auth/recovery/rotate";
    let reply = send(&db, Method::POST, path, &headers, Some(body)).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn a_known_device_has_its_own_limit(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    let (device, _) = known_device(&db, &account).await;
    for _ in 0..5 {
        let reply = login_from(&db, &account, 'c', &device).await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    }
    let reply = login_from(&db, &account, PASSWORD, &device).await;
    assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
    let reply = login_from(&db, &account, PASSWORD, "").await;
    assert_eq!(reply.status, StatusCode::OK);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn devices_are_forgotten_when_ended_elsewhere_or_after_recovery(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    let (lost, lost_token) = known_device(&db, &account).await;
    let (kept, kept_token) = known_device(&db, &account).await;
    let current = |token: &str| {
        let bearer = format!("Bearer {token}");
        let db = db.clone();
        async move {
            let headers = [("authorization", bearer.as_str())];
            let reply = send(&db, Method::GET, "/auth/session", &headers, None).await;
            reply.body["session_id"].as_str().unwrap().to_owned()
        }
    };
    let path = format!("/auth/sessions/{}", current(&lost_token).await);
    let bearer = format!("Bearer {kept_token}");
    let headers = [("authorization", bearer.as_str())];
    let reply = send(&db, Method::DELETE, &path, &headers, None).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);

    lock_account(&db, &account).await;
    let reply = login_from(&db, &account, PASSWORD, &lost).await;
    assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
    let reply = login_from(&db, &account, PASSWORD, &kept).await;
    assert_eq!(reply.status, StatusCode::OK);

    let pending = post(&db, "/auth/recovery", recover(&account, kit(RECOVERY)))
        .await
        .body;
    assert_eq!(finish(&db, &pending, 'd', 'e').await.status, StatusCode::OK);
    for _ in 0..5 {
        login_from(&db, &pending, 'c', "").await;
    }
    let reply = login_from(&db, &pending, 'd', &kept).await;
    assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn browsers_stay_known_after_signing_out(db: PgPool) {
    let (account, _) = sign_up(&db).await;
    forget_used_codes(&db).await;
    let reply = login(&db, &account, PASSWORD, &code(&account), "web").await;
    assert!(reply.body.get("device_token").is_none());
    let cookies: Vec<_> = reply
        .headers
        .get_all("set-cookie")
        .iter()
        .map(|value| value.to_str().unwrap())
        .collect();
    assert_eq!(cookies.len(), 2);
    assert!(
        cookies
            .iter()
            .all(|c| c.contains("Secure; HttpOnly; SameSite=Strict"))
    );
    let pairs: Vec<_> = cookies
        .iter()
        .map(|c| c.split(';').next().unwrap())
        .collect();
    let all = pairs.join("; ");

    let headers = [("cookie", all.as_str()), ("sec-fetch-site", "same-origin")];
    let reply = send(&db, Method::POST, "/auth/logout", &headers, None).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    let expired: Vec<_> = reply.headers.get_all("set-cookie").iter().collect();
    assert_eq!(expired.len(), 1);
    assert!(expired[0].to_str().unwrap().starts_with("__Host-agrat=;"));

    lock_account(&db, &account).await;
    let device = pairs
        .iter()
        .find(|pair| pair.starts_with("__Host-agrat-device="))
        .unwrap();
    forget_used_codes(&db).await;
    let body = json!({
        "username": account["username"],
        "password_key": key(PASSWORD),
        "totp_code": code(&account),
        "client": "web",
    });
    let headers = [("cookie", *device)];
    let reply = send(&db, Method::POST, "/auth/login", &headers, Some(body)).await;
    assert_eq!(reply.status, StatusCode::OK);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn changing_the_password_signs_out_other_devices(db: PgPool) {
    let (account, other_token) = sign_up(&db).await;
    let (device, token) = known_device(&db, &account).await;
    let bearer = format!("Bearer {token}");
    let headers = [("authorization", bearer.as_str())];
    forget_used_codes(&db).await;
    let otp = code(&account);
    let body = |password, otp: &str| {
        json!({
            "password_key": key(password),
            "totp_code": otp,
            "new_password_key": key('d'),
            "locked_account_key": locked('d'),
        })
    };
    let change = |body| send(&db, Method::POST, "/auth/password", &headers, Some(body));
    for wrong in [body('c', &otp), body(PASSWORD, "")] {
        assert_eq!(change(wrong).await.status, StatusCode::UNAUTHORIZED);
    }
    let session = "/auth/session";
    assert_eq!(get_status(&db, session, &other_token).await, StatusCode::OK);

    let reply = change(body(PASSWORD, &otp)).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    assert_eq!(get_status(&db, session, &token).await, StatusCode::OK);
    assert_eq!(
        get_status(&db, session, &other_token).await,
        StatusCode::UNAUTHORIZED
    );

    let old = login_from(&db, &account, PASSWORD, &device).await;
    assert_eq!(old.status, StatusCode::UNAUTHORIZED);
    let new = login_from(&db, &account, 'd', &device).await;
    assert_eq!(new.body["locked_account_key"], locked('d'));

    // The kit still works.
    let kit = json!({"username": account["username"], "recovery": kit(RECOVERY)});
    let recovery = post(&db, "/auth/recovery", kit).await;
    assert_eq!(recovery.body["locked_account_key"], locked(RECOVERY));
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn deleting_an_account_leaves_nothing_behind(db: PgPool) {
    let (account, token) = sign_up(&db).await;
    let recovery = json!({"username": account["username"], "recovery": kit(RECOVERY)});
    let pending = post(&db, "/auth/recovery", recovery).await;
    assert_eq!(pending.status, StatusCode::OK);
    let bearer = format!("Bearer {token}");
    let headers = [("authorization", bearer.as_str())];
    forget_used_codes(&db).await;
    let otp = code(&account);
    let delete = |password, otp: &str| {
        let body = json!({"password_key": key(password), "totp_code": otp});
        send(
            &db,
            Method::POST,
            "/auth/account/delete",
            &headers,
            Some(body),
        )
    };
    let users = || sqlx::query_scalar::<_, i64>("SELECT count(*) FROM agrat.users").fetch_one(&db);
    assert_eq!(delete('c', &otp).await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(users().await.unwrap(), 1);

    let reply = delete(PASSWORD, &otp).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    assert_eq!(reply.headers.get_all("set-cookie").iter().count(), 2);
    let left: i64 = sqlx::query_scalar(
        "SELECT (SELECT count(*) FROM agrat.users) + (SELECT count(*) FROM agrat.devices)
              + (SELECT count(*) FROM agrat.sessions) + (SELECT count(*) FROM agrat.enrollments)
              + (SELECT count(*) FROM agrat.login_attempts)",
    )
    .fetch_one(&db)
    .await
    .unwrap();
    assert_eq!(left, 0);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn sync_is_account_scoped_conditional_and_retryable(db: PgPool) {
    let (_, token) = sign_up(&db).await;
    let (_, other) = sign_up(&db).await;
    let bearer = format!("Bearer {token}");
    let second = format!("Bearer {other}");
    let headers = [("authorization", bearer.as_str())];
    let others = [("authorization", second.as_str())];
    let profile = send(&db, Method::GET, "/auth/session", &headers, None)
        .await
        .body;
    let other_profile = send(&db, Method::GET, "/auth/session", &others, None)
        .await
        .body;
    let account = json!({"owner":profile["user_id"],"account_key_version":1});
    let other_account = json!({"owner":other_profile["user_id"],"account_key_version":1});
    let id = uuid::Uuid::new_v4();
    let first = uuid::Uuid::new_v4();
    let file = json!({"head":{"id":id,"revision":first,"generation":1},
        "locked_key":data_encoding::BASE64.encode(&[1;61]), "payload":data_encoding::BASE64.encode(&[1;50])});
    let save = |body| send(&db, Method::POST, "/sync/write", &headers, Some(body));
    let initial = json!({"account":account,"file":file});
    assert_eq!(save(initial.clone()).await.status, 204);
    assert_eq!(save(initial.clone()).await.status, 204);
    assert_eq!(
        send(
            &db,
            Method::POST,
            "/sync/write",
            &others,
            Some(initial.clone())
        )
        .await
        .status,
        401
    );
    assert_eq!(
        send(
            &db,
            Method::POST,
            "/sync/read",
            &others,
            Some(json!({"account":other_account,"id":id}))
        )
        .await
        .status,
        404
    );
    assert_eq!(
        send(
            &db,
            Method::POST,
            "/sync/list",
            &others,
            Some(other_account)
        )
        .await
        .body,
        json!([])
    );
    let read = send(
        &db,
        Method::POST,
        "/sync/read",
        &headers,
        Some(json!({"account":account,"id":id})),
    )
    .await;
    assert_eq!(read.body, file);
    let mut stale = initial.clone();
    stale["account"]["account_key_version"] = json!(2);
    assert_eq!(save(stale).await.status, 412);
    let mut malformed = initial.clone();
    malformed["file"]["payload"] = json!("plaintext");
    assert_eq!(save(malformed).await.status, 400);
    let update = || {
        let mut request = initial.clone();
        request["previous"] = json!(first);
        request["file"]["head"]["generation"] = json!(2);
        request["file"]["head"]["revision"] = json!(uuid::Uuid::new_v4());
        request
    };
    let (a, b) = tokio::join!(save(update()), save(update()));
    let mut statuses = [a.status.as_u16(), b.status.as_u16()];
    statuses.sort();
    assert_eq!(statuses, [204, 409]);
    assert_eq!(save(initial).await.status, 409);
    let list = send(&db, Method::POST, "/sync/list", &headers, Some(account)).await;
    assert_eq!(list.body.as_array().unwrap().len(), 1);
    assert_eq!(list.body[0]["generation"], 2);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn chunks_are_private_ordered_and_immutable_after_publish(db: PgPool) {
    let (_, token) = sign_up(&db).await;
    let (_, other) = sign_up(&db).await;
    let bearer = format!("Bearer {token}");
    let second = format!("Bearer {other}");
    let headers = [("authorization", bearer.as_str())];
    let others = [("authorization", second.as_str())];
    let profile = send(&db, Method::GET, "/auth/session", &headers, None)
        .await
        .body;
    let account = json!({"owner":profile["user_id"],"account_key_version":1});
    let id = uuid::Uuid::new_v4();
    let part = json!({"account":account,"id":id,"index":0,"payload":data_encoding::BASE64.encode(&[1;50])});
    let post = |path, body| send(&db, Method::POST, path, &headers, Some(body));
    assert_eq!(
        send(
            &db,
            Method::POST,
            "/sync/upload",
            &others,
            Some(part.clone())
        )
        .await
        .status,
        401
    );
    let mut bad = part.clone();
    bad["index"] = json!(32);
    assert_eq!(post("/sync/upload", bad.clone()).await.status, 400);
    bad["index"] = json!(1);
    assert_eq!(post("/sync/upload", bad).await.status, 409);
    let owner = profile["user_id"]
        .as_str()
        .unwrap()
        .parse::<uuid::Uuid>()
        .unwrap();
    sqlx::query("INSERT INTO agrat.uploads(owner,file_id,upload_id,chunks) VALUES($1,$2,$3,1)")
        .bind(owner)
        .bind(id)
        .bind(uuid::Uuid::new_v4())
        .execute(&db)
        .await
        .unwrap();
    let read = json!({"account":account,"id":id,"index":0});
    assert_eq!(post("/sync/download", read.clone()).await.status, 404);
    assert_eq!(
        send(&db, Method::POST, "/sync/download", &others, Some(read))
            .await
            .status,
        401
    );
    let mut write = json!({"account":account,"chunks":2,"file":{
        "head":{"id":id,"revision":uuid::Uuid::new_v4(),"generation":1},
        "locked_key":data_encoding::BASE64.encode(&[1;61]),"payload":part["payload"]}});
    assert_eq!(post("/sync/write", write.clone()).await.status, 409);
    write["chunks"] = json!(1);
    assert_eq!(post("/sync/write", write).await.status, 204);
    assert_eq!(post("/sync/upload", part).await.status, 409);
}

#[sqlx::test]
#[ignore = "requires DATABASE_URL with permission to create test databases"]
async fn slow_storage_holds_no_lock_and_leaves_no_orphan(db: PgPool) {
    let (_, token) = sign_up(&db).await;
    let bearer = format!("Bearer {token}");
    let headers = [("authorization", bearer.as_str())];
    let profile = send(&db, Method::GET, "/auth/session", &headers, None)
        .await
        .body;
    let owner: uuid::Uuid = profile["user_id"].as_str().unwrap().parse().unwrap();

    // S3 that answers a PUT only when told to.
    let (seen, mut requests) = tokio::sync::mpsc::unbounded_channel();
    let release = std::sync::Arc::new(tokio::sync::Notify::new());
    let gate = release.clone();
    let s3 = axum::Router::new().fallback(move |method: Method, uri: axum::http::Uri| {
        let (seen, gate) = (seen.clone(), gate.clone());
        async move {
            seen.send((method.clone(), uri.path().to_owned())).unwrap();
            if method == Method::PUT {
                gate.notified().await;
                return (StatusCode::OK, [("etag", "\"1\"")]);
            }
            (StatusCode::NO_CONTENT, [("etag", "\"1\"")])
        }
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let endpoint = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, s3).await.unwrap() });

    let id = uuid::Uuid::new_v4();
    let upload = |index: i32| {
        let part = json!({"account":{"owner":owner,"account_key_version":1},"id":id,
            "index":index,"payload":data_encoding::BASE64.encode(&[1;50])});
        let request = Request::post("/sync/upload")
            .header("authorization", &bearer)
            .header("content-type", "application/json")
            .body(Body::from(part.to_string()))
            .unwrap();
        tokio::spawn(router(common::state_with(db.clone(), &endpoint)).oneshot(request))
    };

    let first = upload(0);
    assert_eq!(requests.recv().await.unwrap().0, Method::PUT);
    sqlx::query("SELECT id FROM agrat.users WHERE id=$1 FOR UPDATE NOWAIT")
        .bind(owner)
        .execute(&db)
        .await
        .unwrap();
    release.notify_one();
    assert_eq!(first.await.unwrap().unwrap().status(), 200);

    let second = upload(1);
    let (_, path) = requests.recv().await.unwrap();
    sqlx::query("DELETE FROM agrat.users WHERE id=$1")
        .bind(owner)
        .execute(&db)
        .await
        .unwrap();
    release.notify_one();
    assert_eq!(second.await.unwrap().unwrap().status(), 401);
    assert_eq!(requests.recv().await.unwrap(), (Method::DELETE, path));
}
