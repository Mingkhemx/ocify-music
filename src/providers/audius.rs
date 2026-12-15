use reqwest::Client;
use serde::Deserialize;
use url::Url;

use crate::error::AppError;
use crate::models::{MusicSource, StreamKind, Track};
use crate::providers::normalize_https;

const AUDIUS_HOSTS: &[&str] = &[
    "https://discoveryprovider.audius.co",
    "https://discoveryprovider2.audius.co",
    "https://discoveryprovider3.audius.co",
];

const APP_NAME: &str = "ocify";

#[derive(Debug, Deserialize)]
struct AudiusResponse<T> {
    data: Option<Vec<T>>,
}

#[derive(Debug, Deserialize)]
struct AudiusTrack {
    id: String,
    title: Option<String>,
    duration: Option<u32>,
    genre: Option<String>,
    release_date: Option<String>,
    is_streamable: Option<bool>,
    artwork: Option<AudiusArtwork>,
    user: Option<AudiusUser>,
}

#[derive(Debug, Deserialize)]
struct AudiusArtwork {
    #[serde(rename = "480x480")]
    medium: Option<String>,
    #[serde(rename = "150x150")]
    small: Option<String>,
    #[serde(rename = "1000x1000")]
    large: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AudiusUser {
    id: Option<String>,
    name: Option<String>,
}

pub fn audius_fallback_streams(track_id: &str) -> Vec<String> {
    AUDIUS_HOSTS
        .iter()
        .map(|host| format!("{host}/v1/tracks/{track_id}/stream?app_name={APP_NAME}"))
        .collect()
}

pub async fn fetch_trending(
    client: &Client,
    genre: Option<&str>,
    limit: usize,
) -> Result<Vec<Track>, AppError> {
    let mut last_err = String::from("tidak ada host Audius yang merespons");
    for host in AUDIUS_HOSTS {
        let Ok(mut url) = Url::parse(&format!("{host}/v1/tracks/trending")) else {
            continue;
        };
        {
            let mut pairs = url.query_pairs_mut();
            pairs.append_pair("app_name", APP_NAME);
            pairs.append_pair("time", "week");
            pairs.append_pair("limit", &limit.to_string());
            if let Some(g) = genre.filter(|value| !value.trim().is_empty()) {
                pairs.append_pair("genre", g.trim());
            }
        }
        match fetch_tracks_from_url(client, url).await {
            Ok(tracks) if !tracks.is_empty() => return Ok(tracks),
            Ok(_) => continue,
            Err(err) => last_err = err.to_string(),
        }
    }
    Err(AppError::Upstream(last_err))
}

pub async fn search_tracks(
    client: &Client,
    query: &str,
    limit: usize,
) -> Result<Vec<Track>, AppError> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    let mut last_err = String::from("pencarian Audius gagal");
    for host in AUDIUS_HOSTS {
        let Ok(mut url) = Url::parse(&format!("{host}/v1/tracks/search")) else {
            continue;
        };
        {
            let mut pairs = url.query_pairs_mut();
            pairs.append_pair("app_name", APP_NAME);
            pairs.append_pair("query", trimmed);
            pairs.append_pair("limit", &limit.to_string());
        }
        match fetch_tracks_from_url(client, url).await {
            Ok(tracks) => return Ok(tracks),
            Err(err) => last_err = err.to_string(),
        }
    }
    Err(AppError::Upstream(last_err))
}

async fn fetch_tracks_from_url(client: &Client, url: Url) -> Result<Vec<Track>, AppError> {
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|err| AppError::Upstream(format!("Audius: {err}")))?;
    if !resp.status().is_success() {
        return Err(AppError::Upstream(format!("Audius HTTP {}", resp.status())));
    }
    let parsed: AudiusResponse<AudiusTrack> = resp
        .json()
        .await
        .map_err(|err| AppError::Upstream(format!("Audius JSON: {err}")))?;

    let mut tracks = Vec::new();
    for (idx, item) in parsed.data.unwrap_or_default().into_iter().enumerate() {
        if item.is_streamable == Some(false) {
            continue;
        }
        let Some(title) = item.title.filter(|t| !t.trim().is_empty()) else {
            continue;
        };
        let duration_sec = item.duration.unwrap_or(0);
        if duration_sec == 0 {
            continue;
        }
        let artwork = item
            .artwork
            .and_then(|a| a.medium.or(a.large).or(a.small))
            .map(|u| normalize_https(&u))
            .unwrap_or_default();
        let (artist, artist_id) = match item.user {
            Some(user) => (
                user.name.unwrap_or_else(|| String::from("Artis Audius")),
                user.id,
            ),
            None => (String::from("Artis Audius"), None),
        };
        let rank = u32::try_from(idx + 1).ok();
        let id = item.id;
        tracks.push(Track {
            audio_url: format!("/api/stream/audius/{id}"),
            id: format!("audius:{id}"),
            title,
            artist,
            artist_id: artist_id.map(|aid| format!("audius:{aid}")),
            album: String::from("Single"),
            album_id: None,
            artwork,
            duration_sec,
            stream_kind: StreamKind::Full,
            source: MusicSource::Audius,
            genre: item.genre,
            release_date: item.release_date,
            rank,
        });
    }
    Ok(tracks)
}
