//! Lock the user or invite before touching its enrollment to avoid deadlocks.
pub mod devices;
pub mod enrollments;
pub mod invites;
pub mod sessions;
pub mod users;

pub type Tx = sqlx::Transaction<'static, sqlx::Postgres>;
