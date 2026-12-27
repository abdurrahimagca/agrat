use super::Tx;
use crate::auth::crypto;
use uuid::Uuid;

/// Who an enrollment is for.
pub enum Owner {
    /// A new account.
    Invite(Vec<u8>),
    /// A recovery of an existing one.
    User(Uuid),
}

pub struct PendingEnrollment {
    pub owner: Owner,
    pub username: String,
    pub totp_secret: Vec<u8>,
}

/// Replaces any unfinished enrollment of the same owner.
pub async fn replace(tx: &mut Tx, token: &str, enrollment: &PendingEnrollment) -> sqlx::Result<()> {
    let (invite_hash, user_id) = match &enrollment.owner {
        Owner::Invite(hash) => (Some(hash), None),
        Owner::User(id) => (None, Some(id)),
    };
    sqlx::query_file!(
        "src/auth/repository/sql/enrollments/delete_pending.sql",
        invite_hash,
        user_id
    )
    .execute(&mut **tx)
    .await?;
    sqlx::query_file!(
        "src/auth/repository/sql/enrollments/create.sql",
        crypto::hash(token),
        invite_hash,
        user_id,
        &enrollment.username,
        &enrollment.totp_secret
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Removes the enrollment, so it works once. Rolling back keeps it.
pub async fn take(tx: &mut Tx, token: &str) -> sqlx::Result<Option<PendingEnrollment>> {
    let token_hash = crypto::hash(token);
    sqlx::query_file!(
        "src/auth/repository/sql/enrollments/lock_user.sql",
        &token_hash
    )
    .fetch_optional(&mut **tx)
    .await?;
    sqlx::query_file!(
        "src/auth/repository/sql/enrollments/lock_invite.sql",
        &token_hash
    )
    .fetch_optional(&mut **tx)
    .await?;
    let row: Option<EnrollmentRow> = sqlx::query_file_as!(
        EnrollmentRow,
        "src/auth/repository/sql/enrollments/take.sql",
        &token_hash
    )
    .fetch_optional(&mut **tx)
    .await?;
    Ok(row.and_then(EnrollmentRow::into_pending))
}

/// The table allows exactly one of `invite_hash` and `user_id`.
struct EnrollmentRow {
    invite_hash: Option<Vec<u8>>,
    user_id: Option<Uuid>,
    username: String,
    totp_secret: Vec<u8>,
}

impl EnrollmentRow {
    fn into_pending(self) -> Option<PendingEnrollment> {
        let owner = match (self.user_id, self.invite_hash) {
            (Some(id), _) => Owner::User(id),
            (None, hash) => Owner::Invite(hash?),
        };
        Some(PendingEnrollment {
            owner,
            username: self.username,
            totp_secret: self.totp_secret,
        })
    }
}

pub async fn cancel_recovery(tx: &mut Tx, user_id: Uuid) -> sqlx::Result<()> {
    sqlx::query_file!(
        "src/auth/repository/sql/enrollments/cancel_recovery.sql",
        user_id
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}
