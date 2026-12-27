use agrat_api::{auth::AuthKeys, config::Config, state::AppState, storage::Storage};
use sqlx::{PgPool, postgres::PgConnectOptions};
use tokio::{
    net::TcpListener,
    signal::unix::{SignalKind, signal},
};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let config = Config::from_env()?;
    let storage = Storage::new(config.s3)?;
    // Keep SQLx history in public even after the schema named like the login exists.
    let options = config
        .database_url
        .parse::<PgConnectOptions>()?
        .options([("search_path", "public,agrat")]);
    let db = PgPool::connect_with(options).await?;
    sqlx::migrate!().run(&db).await?;

    let listener = TcpListener::bind(config.addr).await?;
    eprintln!("Listening on {}", listener.local_addr()?);
    let mut interrupt = signal(SignalKind::interrupt())?;
    let mut terminate = signal(SignalKind::terminate())?;
    let auth = AuthKeys::new(&config.auth_secret);
    let app = agrat_api::router(AppState { db, storage, auth });
    axum::serve(listener, app)
        .with_graceful_shutdown(async move {
            tokio::select! {
                _ = interrupt.recv() => {}
                _ = terminate.recv() => {}
            }
        })
        .await?;
    Ok(())
}
