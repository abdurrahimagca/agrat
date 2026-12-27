pub mod auth;
pub mod config;
mod error;
mod health;
pub mod state;
pub mod storage;

use axum::Router;
use tower_http::services::ServeDir;
use utoipa::OpenApi;
use utoipa_axum::router::OpenApiRouter;

use state::AppState;

#[derive(OpenApi)]
struct ApiDoc;

fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::with_openapi(ApiDoc::openapi())
        .merge(health::router())
        .merge(auth::router())
}

pub fn router(state: AppState) -> Router {
    let app: Router = routes().with_state(state).into();
    app.fallback_service(ServeDir::new("apps/web/dist"))
}

pub fn openapi() -> utoipa::openapi::OpenApi {
    routes().into_openapi()
}
