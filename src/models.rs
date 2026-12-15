use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum StreamKind {
    Full,
    Preview,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MusicSource {
    Audius,
    Apple,
    Deezer,
    Youtube,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Track {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub artist_id: Option<String>,
    pub album: String,
    pub album_id: Option<String>,
    pub artwork: String,
    pub audio_url: String,
    pub duration_sec: u32,
    pub stream_kind: StreamKind,
    pub source: MusicSource,
    pub genre: Option<String>,
    pub release_date: Option<String>,
    pub rank: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlbumSummary {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub artwork: String,
    pub source: MusicSource,
    pub release_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlbumDetail {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub artwork: String,
    pub source: MusicSource,
    pub release_date: Option<String>,
    pub genre: Option<String>,
    pub tracks: Vec<Track>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArtistSummary {
    pub id: String,
    pub name: String,
    pub image: String,
    pub source: MusicSource,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArtistDetail {
    pub id: String,
    pub name: String,
    pub image: String,
    pub fans: Option<u64>,
    pub tracks: Vec<Track>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HomePayload {
    pub featured: Option<Track>,
    pub full_trending: Vec<Track>,
    pub dj_viral: Vec<Track>,
    pub chart_indonesia: Vec<Track>,
    pub chart_global: Vec<Track>,
    pub albums: Vec<AlbumSummary>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChartPayload {
    pub region: String,
    pub label: String,
    pub source_note: String,
    pub tracks: Vec<Track>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchPayload {
    pub query: String,
    pub scope: String,
    pub tracks: Vec<Track>,
    pub albums: Vec<AlbumSummary>,
    pub artists: Vec<ArtistSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricLine {
    pub time_ms: u64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricsPayload {
    pub found: bool,
    pub synced: Vec<LyricLine>,
    pub plain: Option<String>,
    pub source: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResolvedTrackPayload {
    pub resolved: bool,
    pub audio_url: String,
    pub duration_sec: u32,
    pub video_id: String,
    pub matched_title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecommendationsPayload {
    pub personalized: bool,
    pub tracks: Vec<Track>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthPayload {
    pub status: String,
    pub service: String,
    pub version: String,
}
