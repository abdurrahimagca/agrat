use super::endpoint;

#[test]
fn requires_secure_origin_except_for_local_development() {
    assert!(endpoint("http://127.0.0.1:8333").is_ok());
    assert!(endpoint("https://example.com/").is_ok());
    for invalid in [
        "http://example.com",
        "https://example.com/bucket",
        "https://user:pass@example.com",
        "https://example.com/?key=1",
    ] {
        assert!(endpoint(invalid).is_err());
    }
}
