use axum::extract::FromRef;
use sqlx::PgPool;

use crate::storage::Storage;

/// Shared dependencies. Handlers extract the field they need, such as `State<PgPool>`.
#[derive(Clone, FromRef)]
pub struct AppState {
    pub db: PgPool,
    pub storage: Storage,
}
