use std::collections::HashSet;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::extract::{Path, Query, State};
use axum::http::HeaderMap;
use axum::response::Response;
use axum::routing::get;
use axum::{Json, Router};
use reqwest::Client;
use serde::Deserialize;
use tower_http::compression::CompressionLayer;
use tower_http::services::{ServeDir, ServeFile};

use crate::cache::TtlCache;
use crate::error::AppError;
use crate::models::{
    AlbumDetail, AlbumSummary, ArtistDetail, ChartPayload, HealthPayload, HomePayload,
    LyricsPayload, MusicSource, RecommendationsPayload, ResolvedTrackPayload, SearchPayload,
    StreamKind, Track,
};
use crate::providers::itunes::ItunesRegion;
use crate::providers::ytdlp::{self, ResolvedStream};
use crate::providers::{audius, deezer, itunes, lyrics, youtube};
use crate::proxy;
use crate::recommend::{self, RecommendationRequest};

const CHART_TTL: Duration = Duration::from_secs(300);
const SEARCH_TTL: Duration = Duration::from_secs(120);
const DETAIL_TTL: Duration = Duration::from_secs(600);
const LYRICS_TTL: Duration = Duration::from_secs(1800);
const YTDLP_TTL: Duration = Duration::from_secs(5400);

#[derive(Debug)]
pub struct AppState {
    pub http: Client,
    pub stream_http: Client,
    pub home_cache: TtlCache<HomePayload>,
    pub chart_cache: TtlCache<ChartPayload>,
    pub search_cache: TtlCache<SearchPayload>,
    pub album_cache: TtlCache<AlbumDetail>,
    pub artist_cache: TtlCache<ArtistDetail>,
    pub lyrics_cache: TtlCache<LyricsPayload>,
    pub ytdlp_cache: TtlCache<String>,
    pub yt_streams: TtlCache<Arc<ResolvedStream>>,
}

impl AppState {
    pub fn build() -> Result<Self, reqwest::Error> {
        let http = Client::builder()
            .user_agent("OcifyMusic/0.1 (+https://localhost)")
            .timeout(Duration::from_secs(12))
            .pool_max_idle_per_host(8)
            .build()?;

        let stream_http = Client::builder()
            .user_agent("OcifyMusic/0.1 (+https://localhost)")
            .connect_timeout(Duration::from_secs(10))
            .build()?;

        Ok(Self {
            http,
            stream_http,
            home_cache: TtlCache::new(8),
            chart_cache: TtlCache::new(64),
            search_cache: TtlCache::new(128),
            album_cache: TtlCache::new(128),
            artist_cache: TtlCache::new(128),
            lyrics_cache: TtlCache::new(256),
            ytdlp_cache: TtlCache::new(256),
            yt_streams: TtlCache::new(256),
        })
    }
}

pub fn build_router(state: Arc<AppState>) -> Router {
    let api = Router::new()
        .route("/health", get(health))
        .route("/home", get(home_feed))
        .route("/recommendations", get(recommendations))
        .route("/charts", get(charts))
        .route("/search", get(search))
        .route("/album/{source}/{id}", get(album_detail))
        .route("/artist/{id}", get(artist_detail))
        .route("/lyrics", get(track_lyrics))
        .route("/resolve/full", get(resolve_full_track))
        .route("/stream/audius/{id}", get(stream_audius))
        .route("/stream/yt/{id}", get(stream_yt))
        .route("/proxy/audio", get(proxy_audio))
        .with_state(state);

    let static_service = ServeDir::new("web").not_found_service(ServeFile::new("web/index.html"));

    Router::new()
        .nest("/api", api)
        .fallback_service(static_service)
        .layer(CompressionLayer::new())
}

async fn health() -> Json<HealthPayload> {
    Json(HealthPayload {
        status: String::from("ok"),
        service: String::from("ocify-music"),
        version: String::from(env!("CARGO_PKG_VERSION")),
    })
}

#[derive(Debug, Deserialize)]
struct RecommendationsQuery {
    artists: Option<String>,
    vibe: Option<String>,
    vibe_query: Option<String>,
    exclude: Option<String>,
    seed: Option<usize>,
}

async fn recommendations(
    State(state): State<Arc<AppState>>,
    Query(params): Query<RecommendationsQuery>,
) -> Json<RecommendationsPayload> {
    let artists: Vec<String> = params
        .artists
        .as_deref()
        .unwrap_or_default()
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .take(3)
        .map(ToOwned::to_owned)
        .collect();
    let vibe = params
        .vibe
        .as_deref()
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase();
    let vibe_query = params.vibe_query.as_deref().unwrap_or_default().trim();
    let exclude: HashSet<String> = params
        .exclude
        .as_deref()
        .unwrap_or_default()
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .collect();

    let req = RecommendationRequest {
        artists: &artists,
        vibe: &vibe,
        vibe_query,
        exclude: &exclude,
        seed: params.seed.unwrap_or(0),
    };
    Json(recommend::build_recommendations(&state.http, &req).await)
}

async fn home_feed(State(state): State<Arc<AppState>>) -> Result<Json<HomePayload>, AppError> {
    if let Some(cached) = state.home_cache.get("home").await {
        return Ok(Json(cached));
    }

    let (audius_res, id_res, global_res, deezer_res) = tokio::join!(
        audius::fetch_trending(&state.http, None, 12),
        itunes::fetch_top_songs(&state.http, ItunesRegion::Indonesia, 15),
        itunes::fetch_top_songs(&state.http, ItunesRegion::Global, 15),
        deezer::fetch_charts(&state.http, 12),
    );

    let full_trending = audius_res.unwrap_or_default();
    let chart_indonesia = id_res.unwrap_or_default();
    let chart_global = global_res.unwrap_or_default();
    let albums = deezer_res.map(|bundle| bundle.albums).unwrap_or_default();

    if full_trending.is_empty() && chart_indonesia.is_empty() && chart_global.is_empty() {
        return Err(AppError::Upstream(String::from(
            "semua layanan musik sedang tidak dapat dijangkau",
        )));
    }

    let featured = chart_indonesia
        .first()
        .or_else(|| chart_global.first())
        .or_else(|| full_trending.first())
        .cloned();

    let payload = HomePayload {
        featured,
        full_trending,
        dj_viral: Vec::new(),
        chart_indonesia,
        chart_global,
        albums,
        updated_at: unix_timestamp_string(),
    };
    state
        .home_cache
        .insert(String::from("home"), payload.clone(), CHART_TTL)
        .await;

    Ok(Json(payload))
}

#[derive(Debug, Deserialize)]
struct ChartQuery {
    region: Option<String>,
    genre: Option<String>,
}

async fn charts(
    State(state): State<Arc<AppState>>,
    Query(params): Query<ChartQuery>,
) -> Result<Json<ChartPayload>, AppError> {
    let region = params
        .region
        .as_deref()
        .unwrap_or("id")
        .trim()
        .to_ascii_lowercase();
    let genre = params
        .genre
        .as_deref()
        .map(str::trim)
        .filter(|g| !g.is_empty());
    let cache_key = format!("chart:{region}:{}", genre.unwrap_or("all"));

    if let Some(cached) = state.chart_cache.get(&cache_key).await {
        return Ok(Json(cached));
    }

    let payload = match region.as_str() {
        "id" => ChartPayload {
            region: String::from("id"),
            label: String::from("Top Indonesia"),
            source_note: String::from(
                "Chart Apple Music Indonesia (otomatis diputar penuh via yt-dlp lokal, cadangan pratinjau 30 dtk)",
            ),
            tracks: itunes::fetch_top_songs(&state.http, ItunesRegion::Indonesia, 25).await?,
        },
        "global" => ChartPayload {
            region: String::from("global"),
            label: String::from("Top Global"),
            source_note: String::from(
                "Chart Apple Music Global (otomatis diputar penuh via yt-dlp lokal, cadangan pratinjau 30 dtk)",
            ),
            tracks: itunes::fetch_top_songs(&state.http, ItunesRegion::Global, 25).await?,
        },
        "deezer" => {
            let bundle = deezer::fetch_charts(&state.http, 25).await?;
            ChartPayload {
                region: String::from("deezer"),
                label: String::from("Global Deezer"),
                source_note: String::from(
                    "Chart Global Deezer (otomatis diputar penuh via yt-dlp lokal, cadangan pratinjau 30 dtk)",
                ),
                tracks: bundle.tracks,
            }
        }
        "youtube" => {
            let (category, tracks) = youtube::fetch_category(&state.http, genre, 24).await?;
            ChartPayload {
                region: String::from("youtube"),
                label: format!("YouTube & DJ: {}", category.label),
                source_note: String::from(
                    "Katalog lengkap YouTube: DJ Viral, Remix, Koplo, Phonk, Cover, hingga Pop terbaru (diputar penuh)",
                ),
                tracks,
            }
        }
        "audius" => {
            let label = match genre {
                Some(g) => format!("Lagu Penuh Trending: {g}"),
                None => String::from("Lagu Penuh Trending"),
            };
            ChartPayload {
                region: String::from("audius"),
                label,
                source_note: String::from(
                    "Streaming lagu penuh gratis dari katalog terbuka Audius",
                ),
                tracks: audius::fetch_trending(&state.http, genre, 25).await?,
            }
        }
        _ => {
            return Err(AppError::BadRequest(String::from(
                "region harus salah satu dari: id, global, deezer, youtube, audius",
            )));
        }
    };

    state
        .chart_cache
        .insert(cache_key, payload.clone(), CHART_TTL)
        .await;

    Ok(Json(payload))
}

#[derive(Debug, Deserialize)]
struct SearchQuery {
    q: Option<String>,
    scope: Option<String>,
}

async fn search(
    State(state): State<Arc<AppState>>,
    Query(params): Query<SearchQuery>,
) -> Result<Json<SearchPayload>, AppError> {
    let query = params.q.as_deref().unwrap_or_default().trim().to_owned();
    if query.is_empty() {
        return Err(AppError::BadRequest(String::from(
            "kata kunci pencarian wajib diisi",
        )));
    }
    let scope = params
        .scope
        .as_deref()
        .unwrap_or("all")
        .trim()
        .to_ascii_lowercase();
    let cache_key = format!("search:{scope}:{}", query.to_ascii_lowercase());

    if let Some(cached) = state.search_cache.get(&cache_key).await {
        return Ok(Json(cached));
    }

    let (yt_tracks, audius_tracks, deezer_res, itunes_res) = match scope.as_str() {
        "youtube" => (
            youtube::search_tracks(&state.http, &query, 25)
                .await
                .unwrap_or_default(),
            Vec::new(),
            Ok((Vec::new(), Vec::new(), Vec::new())),
            Ok((Vec::new(), Vec::new())),
        ),
        "full" => {
            let (yt, au) = tokio::join!(
                youtube::search_tracks(&state.http, &query, 18),
                audius::search_tracks(&state.http, &query, 16)
            );
            (
                yt.unwrap_or_default(),
                au.unwrap_or_default(),
                Ok((Vec::new(), Vec::new(), Vec::new())),
                Ok((Vec::new(), Vec::new())),
            )
        }
        "mainstream" => {
            let (dz, it) = tokio::join!(
                deezer::search(&state.http, &query, 18),
                itunes::search_tracks(&state.http, &query, 18)
            );
            (Vec::new(), Vec::new(), dz, it)
        }
        _ => {
            let (yt, au, dz, it) = tokio::join!(
                youtube::search_tracks(&state.http, &query, 18),
                audius::search_tracks(&state.http, &query, 10),
                deezer::search(&state.http, &query, 12),
                itunes::search_tracks(&state.http, &query, 12)
            );
            (yt.unwrap_or_default(), au.unwrap_or_default(), dz, it)
        }
    };

    let (dz_tracks, dz_albums, artists) = deezer_res.unwrap_or_default();
    let (it_tracks, it_albums) = itunes_res.unwrap_or_default();

    let tracks = merge_and_dedupe_tracks(yt_tracks, audius_tracks, dz_tracks, it_tracks);
    let albums = merge_albums(dz_albums, it_albums);

    let payload = SearchPayload {
        query,
        scope,
        tracks,
        albums,
        artists,
    };

    state
        .search_cache
        .insert(cache_key, payload.clone(), SEARCH_TTL)
        .await;

    Ok(Json(payload))
}

async fn album_detail(
    State(state): State<Arc<AppState>>,
    Path((source, id)): Path<(String, String)>,
) -> Result<Json<AlbumDetail>, AppError> {
    let source_lc = source.to_ascii_lowercase();
    let cache_key = format!("album:{source_lc}:{id}");
    if let Some(cached) = state.album_cache.get(&cache_key).await {
        return Ok(Json(cached));
    }

    let detail = match source_lc.as_str() {
        "deezer" => deezer::fetch_album(&state.http, &id).await?,
        "apple" | "itunes" => itunes::fetch_album(&state.http, &id).await?,
        _ => {
            return Err(AppError::BadRequest(String::from(
                "sumber album tidak dikenali",
            )));
        }
    };

    state
        .album_cache
        .insert(cache_key, detail.clone(), DETAIL_TTL)
        .await;
    Ok(Json(detail))
}

async fn artist_detail(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<Json<ArtistDetail>, AppError> {
    let clean_id = id.strip_prefix("deezer:").unwrap_or(&id);
    let cache_key = format!("artist:deezer:{clean_id}");
    if let Some(cached) = state.artist_cache.get(&cache_key).await {
        return Ok(Json(cached));
    }

    let detail = deezer::fetch_artist(&state.http, clean_id).await?;
    state
        .artist_cache
        .insert(cache_key, detail.clone(), DETAIL_TTL)
        .await;
    Ok(Json(detail))
}

#[derive(Debug, Deserialize)]
struct LyricsQuery {
    artist: Option<String>,
    title: Option<String>,
    duration: Option<u32>,
}

async fn track_lyrics(
    State(state): State<Arc<AppState>>,
    Query(params): Query<LyricsQuery>,
) -> Result<Json<LyricsPayload>, AppError> {
    let title = params.title.as_deref().unwrap_or_default().trim();
    let artist = params.artist.as_deref().unwrap_or_default().trim();
    if title.is_empty() {
        return Err(AppError::BadRequest(String::from("judul lagu wajib diisi")));
    }

    let cache_key = format!(
        "lyrics:{}:{}",
        artist.to_ascii_lowercase(),
        title.to_ascii_lowercase()
    );
    if let Some(cached) = state.lyrics_cache.get(&cache_key).await {
        return Ok(Json(cached));
    }

    let payload = lyrics::fetch_lyrics(&state.http, artist, title, params.duration).await?;
    state
        .lyrics_cache
        .insert(cache_key, payload.clone(), LYRICS_TTL)
        .await;
    Ok(Json(payload))
}

#[derive(Debug, Deserialize)]
struct ResolveQuery {
    video_id: Option<String>,
    artist: Option<String>,
    title: Option<String>,
}

async fn resolve_full_track(
    State(state): State<Arc<AppState>>,
    Query(params): Query<ResolveQuery>,
) -> Result<Json<ResolvedTrackPayload>, AppError> {
    let explicit_vid = params
        .video_id
        .as_deref()
        .map(str::trim)
        .filter(|id| !id.is_empty());
    let artist = params.artist.as_deref().unwrap_or_default().trim();
    let title = params.title.as_deref().unwrap_or_default().trim();

    let resolved = if let Some(vid) = explicit_vid {
        if !ytdlp::is_valid_video_id(vid) {
            return Err(AppError::BadRequest(String::from(
                "ID video YouTube tidak valid",
            )));
        }
        if let Some(stream) = state.yt_streams.get(vid).await {
            stream
        } else {
            let fresh = Arc::new(ytdlp::resolve_by_video_id(vid, title).await?);
            let stored_id = fresh.video_id.to_owned();
            state
                .yt_streams
                .insert(stored_id, Arc::clone(&fresh), YTDLP_TTL)
                .await;
            fresh
        }
    } else {
        if title.is_empty() {
            return Err(AppError::BadRequest(String::from("judul lagu wajib diisi")));
        }
        let cache_key = format!(
            "yt:{}:{}",
            artist.to_ascii_lowercase(),
            title.to_ascii_lowercase()
        );
        if let Some(vid) = state.ytdlp_cache.get(&cache_key).await
            && let Some(stream) = state.yt_streams.get(&vid).await
        {
            stream
        } else {
            let fresh = Arc::new(ytdlp::resolve_full_audio(artist, title).await?);
            let vid = fresh.video_id.to_owned();
            state
                .yt_streams
                .insert(vid.to_owned(), Arc::clone(&fresh), YTDLP_TTL)
                .await;
            state.ytdlp_cache.insert(cache_key, vid, YTDLP_TTL).await;
            fresh
        }
    };

    Ok(Json(ResolvedTrackPayload {
        resolved: true,
        audio_url: format!("/api/stream/yt/{}", resolved.video_id),
        duration_sec: resolved.duration_sec,
        video_id: resolved.video_id.to_owned(),
        matched_title: resolved.matched_title.to_owned(),
    }))
}

async fn stream_yt(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    if !ytdlp::is_valid_video_id(&id) {
        return Err(AppError::BadRequest(String::from("ID stream tidak valid")));
    }
    let entry = state.yt_streams.get(&id).await.ok_or(AppError::NotFound)?;
    proxy::stream_resolved_audio(
        &state.stream_http,
        &entry.upstream_url,
        entry.user_agent.as_deref(),
        &entry.content_type,
        &headers,
    )
    .await
}

async fn stream_audius(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    proxy::stream_audius_track(&state.stream_http, &id, &headers).await
}

#[derive(Debug, Deserialize)]
struct ProxyAudioQuery {
    url: String,
}

async fn proxy_audio(
    State(state): State<Arc<AppState>>,
    Query(params): Query<ProxyAudioQuery>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    proxy::stream_proxied_audio(&state.stream_http, &params.url, &headers).await
}

/// Interleaves YouTube, Audius, Deezer, and Apple results while removing duplicates.
fn merge_and_dedupe_tracks(
    youtube_tracks: Vec<Track>,
    full_tracks: Vec<Track>,
    deezer_tracks: Vec<Track>,
    itunes_tracks: Vec<Track>,
) -> Vec<Track> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    let mut push_unique = |track: Track| {
        let key = format!(
            "{}::{}",
            track.title.trim().to_ascii_lowercase(),
            track.artist.trim().to_ascii_lowercase()
        );
        if seen.insert(key) {
            out.push(track);
        }
    };

    for track in youtube_tracks {
        push_unique(track);
    }
    for track in full_tracks {
        push_unique(track);
    }
    for track in deezer_tracks {
        push_unique(track);
    }
    for track in itunes_tracks {
        push_unique(track);
    }

    // Keep full-length YouTube and Audius streams prominent while preserving per-source relevance.
    out.sort_by_key(|track| match (track.stream_kind, track.source) {
        (StreamKind::Full, MusicSource::Youtube) => 0_u8,
        (StreamKind::Full, _) => 1_u8,
        (StreamKind::Preview, MusicSource::Deezer) => 2_u8,
        (StreamKind::Preview, _) => 3_u8,
    });
    out
}

fn merge_albums(primary: Vec<AlbumSummary>, secondary: Vec<AlbumSummary>) -> Vec<AlbumSummary> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for album in primary.into_iter().chain(secondary) {
        let key = format!(
            "{}::{}",
            album.title.trim().to_ascii_lowercase(),
            album.artist.trim().to_ascii_lowercase()
        );
        if seen.insert(key) {
            out.push(album);
            if out.len() >= 10 {
                break;
            }
        }
    }
    out
}

fn unix_timestamp_string() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs().to_string())
        .unwrap_or_else(|_| String::from("0"))
}
