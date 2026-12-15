use axum::body::Body;
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::Response;
use futures_util::TryStreamExt;
use reqwest::Client;
use url::Url;

use crate::error::AppError;
use crate::providers::audius::audius_fallback_streams;

const ALLOWED_AUDIO_SUFFIXES: &[&str] = &[
    "audius.co",
    "dzcdn.net",
    "itunes.apple.com",
    "mzstatic.com",
    "audio-ssl.itunes.apple.com",
];

pub fn is_allowed_audio_url(raw: &str) -> Option<Url> {
    let parsed = Url::parse(raw).ok()?;
    if parsed.scheme() != "https" {
        return None;
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return None;
    }
    let host = parsed.host_str()?.to_ascii_lowercase();
    let allowed = ALLOWED_AUDIO_SUFFIXES
        .iter()
        .any(|suffix| host == *suffix || host.ends_with(&format!(".{suffix}")));
    if allowed { Some(parsed) } else { None }
}

pub fn is_valid_audius_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

pub async fn stream_audius_track(
    client: &Client,
    track_id: &str,
    req_headers: &HeaderMap,
) -> Result<Response, AppError> {
    if !is_valid_audius_id(track_id) {
        return Err(AppError::BadRequest(String::from(
            "ID lagu Audius tidak valid",
        )));
    }

    let range = req_headers.get(header::RANGE).and_then(|v| v.to_str().ok());
    let mut last_err = String::from("stream Audius gagal");

    for candidate in audius_fallback_streams(track_id) {
        match forward_stream(client, &candidate, range, None, None).await {
            Ok(resp) => return Ok(resp),
            Err(err) => last_err = err.to_string(),
        }
    }
    Err(AppError::Upstream(last_err))
}

pub async fn stream_proxied_audio(
    client: &Client,
    raw_url: &str,
    req_headers: &HeaderMap,
) -> Result<Response, AppError> {
    let url = is_allowed_audio_url(raw_url).ok_or(AppError::ForbiddenHost)?;
    let range = req_headers.get(header::RANGE).and_then(|v| v.to_str().ok());
    forward_stream(client, url.as_str(), range, None, None).await
}

pub async fn stream_resolved_audio(
    client: &Client,
    upstream_url: &str,
    user_agent: Option<&str>,
    content_type_hint: &str,
    req_headers: &HeaderMap,
) -> Result<Response, AppError> {
    let range = req_headers.get(header::RANGE).and_then(|v| v.to_str().ok());
    forward_stream(
        client,
        upstream_url,
        range,
        user_agent,
        Some(content_type_hint),
    )
    .await
}

async fn forward_stream(
    client: &Client,
    upstream_url: &str,
    range: Option<&str>,
    user_agent: Option<&str>,
    content_type_hint: Option<&str>,
) -> Result<Response, AppError> {
    let mut req = client.get(upstream_url);
    if let Some(range_val) = range {
        req = req.header(header::RANGE, range_val);
    }
    if let Some(ua) = user_agent {
        req = req.header(header::USER_AGENT, ua);
    }
    let upstream = req
        .send()
        .await
        .map_err(|err| AppError::Upstream(format!("audio stream: {err}")))?;

    let status =
        StatusCode::from_u16(upstream.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
    if !status.is_success() && status != StatusCode::PARTIAL_CONTENT {
        return Err(AppError::Upstream(format!("audio HTTP {status}")));
    }

    let mut builder = Response::builder()
        .status(status)
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CACHE_CONTROL, "public, max-age=3600");

    let content_type = upstream
        .headers()
        .get(header::CONTENT_TYPE)
        .cloned()
        .or_else(|| content_type_hint.and_then(|ct| HeaderValue::from_str(ct).ok()))
        .unwrap_or_else(|| HeaderValue::from_static("audio/mpeg"));
    builder = builder.header(header::CONTENT_TYPE, content_type);

    for header_name in [header::CONTENT_LENGTH, header::CONTENT_RANGE] {
        if let Some(value) = upstream.headers().get(&header_name) {
            builder = builder.header(&header_name, value);
        }
    }

    let stream = upstream.bytes_stream().map_err(std::io::Error::other);
    builder
        .body(Body::from_stream(stream))
        .map_err(|err| AppError::Upstream(format!("response build: {err}")))
}

#[cfg(test)]
mod tests {
    use super::{is_allowed_audio_url, is_valid_audius_id};

    #[test]
    fn allows_known_music_cdns_and_blocks_internal_hosts() {
        assert!(is_allowed_audio_url("https://cdnt-preview.dzcdn.net/api/1/test.mp3").is_some());
        assert!(
            is_allowed_audio_url("https://audio-ssl.itunes.apple.com/preview/sample.m4a").is_some()
        );
        assert!(is_allowed_audio_url("http://127.0.0.1:8080/secret").is_none());
        assert!(is_allowed_audio_url("https://evil.example/dzcdn.net/file.mp3").is_none());
        assert!(is_allowed_audio_url("https://user@cdnt-preview.dzcdn.net/file.mp3").is_none());
    }

    #[test]
    fn validates_audius_ids_strictly() {
        assert!(is_valid_audius_id("bpP18AM"));
        assert!(!is_valid_audius_id("../etc/passwd"));
        assert!(!is_valid_audius_id(""));
    }
}
