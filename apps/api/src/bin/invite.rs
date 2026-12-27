//! Prints a new signup code. Run it with `bun api:invite`.
use sqlx::PgPool;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let db = PgPool::connect(&std::env::var("DATABASE_URL")?).await?;
    println!("{}", agrat_api::auth::create_invite(&db).await?);
    Ok(())
}
