mod admission;
mod libraries;
mod library_index;
mod wire_gen;

use axum::{
    Json, Router,
    extract::State,
    http::{HeaderValue, StatusCode},
    routing::get,
};
use serde::{Deserialize, Serialize};
use sqlx::{
    PgPool,
    postgres::{PgConnectOptions, PgPoolOptions},
};
use std::{env, error::Error, fs, net::SocketAddr, str::FromStr, sync::Arc, time::Duration};
use tokio::{
    net::TcpListener,
    signal::unix::{SignalKind, signal},
};
use uuid::Uuid;

use admission::Admission;

struct Server {
    admission: Admission,
    pool: PgPool,
    identity: Identity,
    instance: HeaderValue,
}

#[derive(Clone, Deserialize, Serialize)]
struct Identity {
    source_sha: String,
    expected_database_revision: String,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    tracing_subscriber::fmt().json().init();
    let bind: SocketAddr = env::var("NEXUS_RUST_BIND")
        .unwrap_or_else(|_| "127.0.0.1:8001".into())
        .parse()?;
    let origin = reqwest::Url::parse(&env::var("NEXUS_PYTHON_ORIGIN")?)?;
    if origin.scheme() != "http" || origin.host().is_none() {
        return Err("NEXUS_PYTHON_ORIGIN must be a private HTTP origin".into());
    }
    let identity = serde_json::from_slice(&fs::read(env::var("NEXUS_RUNTIME_IDENTITY_FILE")?)?)?;
    let options = PgConnectOptions::from_str(&env::var("NEXUS_RUST_DATABASE_URL")?)?
        .application_name("nexus-rust")
        .options([
            ("default_transaction_read_only", "on"),
            ("statement_timeout", "5000"),
        ]);
    let pool = PgPoolOptions::new()
        .max_connections(4)
        .acquire_timeout(Duration::from_secs(1))
        .connect_with(options)
        .await?;
    let server = Arc::new(Server {
        admission: Admission::new(origin)?,
        pool: pool.clone(),
        identity,
        instance: HeaderValue::from_str(&Uuid::new_v4().to_string())?,
    });
    let mut term = signal(SignalKind::terminate())?;
    let listener = TcpListener::bind(bind).await?;
    tracing::info!(%bind, instance = ?server.instance, wire = wire_gen::WIRE_REVISION, "serving");
    let result = axum::serve(
        listener,
        Router::new()
            .route("/libraries", get(library_index::handle))
            .route("/readyz", get(ready))
            .with_state(server),
    )
    .with_graceful_shutdown(async move {
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {},
            _ = term.recv() => {},
        }
    })
    .await;
    pool.close().await;
    result?;
    Ok(())
}

async fn ready(
    State(server): State<Arc<Server>>,
) -> Result<([(&'static str, HeaderValue); 1], Json<Identity>), StatusCode> {
    let verified = sqlx::query_scalar::<_, String>(
        "SELECT version_num FROM public.alembic_version
         WHERE (SELECT count(*) FROM public.library_index('00000000-0000-0000-0000-000000000000', true)) >= 0",
    )
    .fetch_all(&server.pool)
    .await;
    match verified {
        Ok(heads) if heads == [server.identity.expected_database_revision.as_str()] => Ok((
            [("x-nexus-rust-instance", server.instance.clone())],
            Json(server.identity.clone()),
        )),
        _ => Err(StatusCode::SERVICE_UNAVAILABLE),
    }
}
