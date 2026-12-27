pub enum AuthError {
    /// Deliberately doesn't say which credential was wrong.
    Unauthorized,
    NotFound,
    InvalidInput,
    UsernameTaken,
    RevisionConflict,
    StaleKey,
    TooManyAttempts {
        retry_after_seconds: i64,
    },
    Internal,
}

impl From<sqlx::Error> for AuthError {
    fn from(error: sqlx::Error) -> Self {
        eprintln!("Database error: {error}");
        Self::Internal
    }
}
