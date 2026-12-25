use sqlx::{PgPool, postgres::PgConnectOptions};
use std::env;
use tokio::{
    net::TcpListener,
    signal::unix::{SignalKind, signal},
};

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
    let mut interrupt = signal(SignalKind::interrupt())?;
    let mut terminate = signal(SignalKind::terminate())?;
    axum::serve(
        listener,
        agrat_api::router(pool).layer(axum::Extension(storage)),
    )
    .with_graceful_shutdown(async move {
        tokio::select! {
            _ = interrupt.recv() => {}
            _ = terminate.recv() => {}
        }
    })
    .await?;
    Ok(())
}
