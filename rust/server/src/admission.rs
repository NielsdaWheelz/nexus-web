use axum::http::{HeaderMap, StatusCode, header::AUTHORIZATION};
use reqwest::{Client, Url, redirect::Policy};
use serde::Deserialize;
use std::time::Duration;
use uuid::Uuid;

use crate::wire_gen::ErrorEnvelope;

pub(crate) struct VerifiedViewer(Uuid);

impl VerifiedViewer {
    pub(crate) fn id(&self) -> Uuid {
        self.0
    }
}

pub(crate) enum AdmissionFailure {
    Unavailable,
    InvalidReply,
    Refused(StatusCode, ErrorEnvelope),
}

pub(crate) struct Admission {
    client: Client,
    endpoint: Url,
}

#[derive(Deserialize)]
struct ViewerReply {
    data: ViewerData,
}

#[derive(Deserialize)]
struct ViewerData {
    user_id: Uuid,
}

impl Admission {
    pub(crate) fn new(mut origin: Url) -> Result<Self, reqwest::Error> {
        origin.set_path("/auth/internal/viewer");
        origin.set_query(None);
        origin.set_fragment(None);
        Ok(Self {
            client: Client::builder()
                .redirect(Policy::none())
                .retry(reqwest::retry::never())
                .no_proxy()
                .timeout(Duration::from_secs(5))
                .build()?,
            endpoint: origin,
        })
    }

    pub(crate) async fn verify(
        &self,
        headers: &HeaderMap,
        request_id: &str,
    ) -> Result<VerifiedViewer, AdmissionFailure> {
        let mut request = self
            .client
            .get(self.endpoint.clone())
            .header("x-request-id", request_id);
        for name in [AUTHORIZATION.as_str(), "x-nexus-wire", "x-nexus-internal"] {
            if let Some(value) = headers.get(name) {
                request = request.header(name, value);
            }
        }
        let response = request.send().await.map_err(|error| {
            tracing::warn!(%request_id, %error, "identity owner unavailable");
            AdmissionFailure::Unavailable
        })?;
        let status = response.status();
        let body = response.bytes().await.map_err(|error| {
            tracing::warn!(%request_id, %error, "identity reply interrupted");
            AdmissionFailure::Unavailable
        })?;
        if status == StatusCode::OK {
            let reply: ViewerReply =
                serde_json::from_slice(&body).map_err(|_| AdmissionFailure::InvalidReply)?;
            return Ok(VerifiedViewer(reply.data.user_id));
        }
        if status.is_client_error() || status.is_server_error() {
            let body = serde_json::from_slice(&body).map_err(|_| AdmissionFailure::InvalidReply)?;
            return Err(AdmissionFailure::Refused(status, body));
        }
        Err(AdmissionFailure::InvalidReply)
    }
}
