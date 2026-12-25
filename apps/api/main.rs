use sqlx::{PgPool, postgres::PgConnectOptions};
use std::env;
use tokio::net::TcpListener;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let storage = agrat_api::storage::Storage::from_env()?;
    // Keep SQLx history in public even after the schema named like the login exists.
    let options = env::var("DATABASE_URL")?
        .parse::<PgConnectOptions>()?
        .options([("search_path", "public,agrat")]);
    let pool = PgPool::connect_with(options).await?;
    sqlx::migrate!().run(&pool).await?;

    let addr = env::var("API_ADDR").unwrap_or_else(|_| "127.0.0.1:3000".into());
    let listener = TcpListener::bind(addr).await?;
    eprintln!("Listening on {}", listener.local_addr()?);
    axum::serve(
        listener,
        agrat_api::router(pool).layer(axum::Extension(storage)),
    )
    .with_graceful_shutdown(async {
        tokio::signal::ctrl_c()
            .await
            .expect("install Ctrl-C handler")
    })
    .await?;
    Ok(())
}
