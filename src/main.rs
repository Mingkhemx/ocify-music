mod cache;
mod error;
mod models;
mod providers;
mod proxy;
mod recommend;
mod routes;

use std::net::SocketAddr;
use std::sync::Arc;

use tokio::net::TcpListener;
use tracing_subscriber::EnvFilter;

use crate::routes::{AppState, build_router};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    tracing_subscriber::fmt().with_env_filter(filter).init();

    let port: u16 = std::env::var("OCIFY_PORT")
        .ok()
        .and_then(|val| val.parse().ok())
        .unwrap_or(3030);
    let addr = SocketAddr::from(([127, 0, 0, 1], port));

    let state = Arc::new(AppState::build()?);
    let app = build_router(state);

    let listener = TcpListener::bind(addr).await?;
    tracing::info!("Ocify Music aktif di http://{addr}");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    Ok(())
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
    tracing::info!("Menghentikan server Ocify Music...");
}
