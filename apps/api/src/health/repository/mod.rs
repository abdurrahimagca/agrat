use sqlx::PgPool;

pub(super) async fn ping(db: &PgPool) -> sqlx::Result<()> {
    sqlx::query_file_scalar!("src/health/repository/sql/ready.sql")
        .fetch_one(db)
        .await?;
    Ok(())
}
