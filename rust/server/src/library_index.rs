use axum::{
    Json,
    extract::{RawQuery, State},
    http::{HeaderMap, HeaderValue, StatusCode, header::CACHE_CONTROL},
    response::{IntoResponse, Response},
};
use std::sync::Arc;
use uuid::Uuid;

use crate::{
    Server,
    admission::AdmissionFailure,
    libraries::{ReadFailure, list_libraries},
    wire_gen::{
        CollectionIndexLibraryOut, DataCollectionIndexLibraryOut, ErrorEnvelope, WireError,
    },
};

pub(crate) async fn handle(
    State(server): State<Arc<Server>>,
    RawQuery(query): RawQuery,
    headers: HeaderMap,
) -> Response {
    let id = headers
        .get("x-request-id")
        .and_then(|value| value.to_str().ok())
        .filter(|id| {
            (1..=128).contains(&id.len())
                && id
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || b"._:-".contains(&c))
        })
        .map_or_else(|| Uuid::new_v4().to_string(), str::to_owned);
    let started = std::time::Instant::now();
    let mut response = match read(&server, &headers, &id, query.as_deref()).await {
        Ok(body) => Json(body).into_response(),
        Err(failure) => failure.respond(&id),
    };
    response
        .headers_mut()
        .insert("x-request-id", HeaderValue::from_str(&id).unwrap());
    response
        .headers_mut()
        .insert("x-nexus-rust-instance", server.instance.clone());
    response
        .headers_mut()
        .insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    tracing::info!(
        request_id = %id,
        instance = ?server.instance,
        status = response.status().as_u16(),
        duration_ms = started.elapsed().as_secs_f64() * 1000.,
        "library index"
    );
    response
}

enum Failure {
    Query,
    AdmissionUnavailable,
    Refused(StatusCode, ErrorEnvelope),
    PoolBusy,
    Internal,
}

impl Failure {
    fn respond(self, id: &str) -> Response {
        let (status, code, message) = match self {
            Self::Query => (
                StatusCode::BAD_REQUEST,
                "E_INVALID_REQUEST",
                "Invalid index query",
            ),
            Self::AdmissionUnavailable => (
                StatusCode::SERVICE_UNAVAILABLE,
                "E_AUTH_UNAVAILABLE",
                "Authentication service unavailable",
            ),
            Self::PoolBusy => (
                StatusCode::SERVICE_UNAVAILABLE,
                "E_DATABASE_BUSY",
                "nexus is busy. wait a moment, then retry.",
            ),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "E_INTERNAL",
                "Internal server error",
            ),
            Self::Refused(status, body) => return (status, Json(body)).into_response(),
        };
        (
            status,
            Json(ErrorEnvelope {
                error: WireError {
                    code: code.into(),
                    message: message.into(),
                    request_id: Some(id.into()),
                    details: None,
                },
            }),
        )
            .into_response()
    }
}

async fn read(
    server: &Server,
    headers: &HeaderMap,
    id: &str,
    query: Option<&str>,
) -> Result<DataCollectionIndexLibraryOut, Failure> {
    let viewer = server
        .admission
        .verify(headers, id)
        .await
        .map_err(|error| match error {
            AdmissionFailure::Unavailable => Failure::AdmissionUnavailable,
            AdmissionFailure::InvalidReply => {
                tracing::error!(request_id = id, "invalid identity reply");
                Failure::Internal
            }
            AdmissionFailure::Refused(status, body) => Failure::Refused(status, body),
        })?;
    // Form decoding skips empty fields. Any other field becomes a key, even an empty key.
    if query.is_some_and(|fields| fields.split('&').any(|field| !field.is_empty())) {
        return Err(Failure::Query);
    }
    let items = list_libraries(&server.pool, viewer)
        .await
        .map_err(|error| match error {
            ReadFailure::Database(sqlx::Error::PoolTimedOut) => Failure::PoolBusy,
            ReadFailure::Database(error) => {
                tracing::error!(request_id = id, %error, "library index query failed");
                Failure::Internal
            }
            ReadFailure::InvalidRole | ReadFailure::InvalidRevision => {
                tracing::error!(request_id = id, "invalid library row");
                Failure::Internal
            }
        })?;
    Ok(DataCollectionIndexLibraryOut {
        data: CollectionIndexLibraryOut { items },
    })
}
