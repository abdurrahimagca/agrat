pub mod config;
mod health;
pub mod state;
pub mod storage;

use axum::Router;
use utoipa::OpenApi;
use utoipa_axum::router::OpenApiRouter;

use state::AppState;

#[derive(OpenApi)]
struct ApiDoc;

fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::with_openapi(ApiDoc::openapi()).merge(health::router())
}

pub fn router(state: AppState) -> Router {
    routes().with_state(state).into()
}

pub fn openapi() -> utoipa::openapi::OpenApi {
    routes().into_openapi()
}
