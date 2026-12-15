use reqwest::Client;
use serde::Deserialize;
use serde_json::Value;
use url::Url;

use crate::error::AppError;
use crate::models::{AlbumDetail, AlbumSummary, MusicSource, StreamKind, Track};
use crate::providers::{normalize_https, proxy_audio_path};

#[derive(Debug, Clone, Copy)]
pub enum ItunesRegion {
    Indonesia,
    Global,
}

impl ItunesRegion {
    fn code(self) -> &'static str {
        match self {
            Self::Indonesia => "id",
            Self::Global => "us",
        }
    }
}

#[derive(Debug, Deserialize)]
struct ItunesSearchResponse {
    results: Option<Vec<ItunesItem>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ItunesItem {
    wrapper_type: Option<String>,
    track_id: Option<u64>,
    collection_id: Option<u64>,
    artist_id: Option<u64>,
    track_name: Option<String>,
    collection_name: Option<String>,
    artist_name: Option<String>,
    preview_url: Option<String>,
    artwork_url100: Option<String>,
    track_time_millis: Option<u64>,
    primary_genre_name: Option<String>,
    release_date: Option<String>,
}

pub fn upgrade_artwork(url: &str) -> String {
    let https = normalize_https(url);
    for suffix in ["100x100bb", "170x170bb", "60x60bb", "55x55bb"] {
        if https.contains(suffix) {
            return https.replace(suffix, "600x600bb");
        }
    }
    https
}

pub async fn fetch_top_songs(
    client: &Client,
    region: ItunesRegion,
    limit: usize,
) -> Result<Vec<Track>, AppError> {
    let clamped = limit.clamp(5, 50);
    let url = format!(
        "https://itunes.apple.com/{}/rss/topsongs/limit={clamped}/json",
        region.code()
    );
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|err| AppError::Upstream(format!("iTunes RSS: {err}")))?;
    if !resp.status().is_success() {
        return Err(AppError::Upstream(format!(
            "iTunes RSS HTTP {}",
            resp.status()
        )));
    }
    let root: Value = resp
        .json()
        .await
        .map_err(|err| AppError::Upstream(format!("iTunes RSS JSON: {err}")))?;

    let entries = root
        .pointer("/feed/entry")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);

    let mut tracks = Vec::with_capacity(entries.len());
    for (idx, entry) in entries.iter().enumerate() {
        if let Some(track) = parse_rss_entry(entry, idx + 1) {
            tracks.push(track);
        }
    }
    Ok(tracks)
}

fn parse_rss_entry(entry: &Value, rank_num: usize) -> Option<Track> {
    let title = entry.pointer("/im:name/label")?.as_str()?.trim().to_owned();
    let artist = entry
        .pointer("/im:artist/label")
        .and_then(Value::as_str)
        .unwrap_or("Artis")
        .trim()
        .to_owned();
    let id_raw = entry
        .pointer("/id/attributes/im:id")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if id_raw.is_empty() {
        return None;
    }

    let album = entry
        .pointer("/im:collection/im:name/label")
        .and_then(Value::as_str)
        .unwrap_or("Single")
        .trim()
        .to_owned();
    let album_id = entry
        .pointer("/im:collection/link/attributes/href")
        .and_then(Value::as_str)
        .and_then(extract_itunes_collection_id);

    let artwork = entry
        .pointer("/im:image")
        .and_then(Value::as_array)
        .and_then(|imgs| imgs.last())
        .and_then(|img| img.pointer("/label"))
        .and_then(Value::as_str)
        .map(upgrade_artwork)
        .unwrap_or_default();

    let (preview_url, duration_sec) = extract_audio_link(entry)?;
    let genre = entry
        .pointer("/category/attributes/label")
        .and_then(Value::as_str)
        .map(ToOwned::to_owned);
    let release_date = entry
        .pointer("/im:releaseDate/label")
        .and_then(Value::as_str)
        .map(|s| s.chars().take(10).collect());

    Some(Track {
        id: format!("apple:{id_raw}"),
        title,
        artist,
        artist_id: None,
        album,
        album_id: album_id.map(|cid| format!("apple:{cid}")),
        artwork,
        audio_url: proxy_audio_path(&normalize_https(&preview_url)),
        duration_sec,
        stream_kind: StreamKind::Preview,
        source: MusicSource::Apple,
        genre,
        release_date,
        rank: u32::try_from(rank_num).ok(),
    })
}

fn extract_audio_link(entry: &Value) -> Option<(String, u32)> {
    let links = entry.get("link")?;
    let candidates: Vec<&Value> = match links {
        Value::Array(arr) => arr.iter().collect(),
        obj @ Value::Object(_) => vec![obj],
        _ => Vec::new(),
    };
    for link in candidates {
        let mime = link
            .pointer("/attributes/type")
            .and_then(Value::as_str)
            .unwrap_or_default();
        if mime.starts_with("audio/") {
            let href = link.pointer("/attributes/href").and_then(Value::as_str)?;
            let millis = link
                .pointer("/im:duration/label")
                .and_then(Value::as_str)
                .and_then(|s| s.parse::<u64>().ok())
                .unwrap_or(30_000);
            let secs = u32::try_from(millis / 1000).unwrap_or(30).max(1);
            return Some((href.to_owned(), secs));
        }
    }
    None
}

fn extract_itunes_collection_id(href: &str) -> Option<String> {
    let parsed = Url::parse(href).ok()?;
    for seg in parsed.path_segments()? {
        if let Some(rest) = seg.strip_prefix("id")
            && !rest.is_empty()
            && rest.chars().all(|c| c.is_ascii_digit())
        {
            return Some(rest.to_owned());
        }
    }
    None
}

pub async fn search_tracks(
    client: &Client,
    query: &str,
    limit: usize,
) -> Result<(Vec<Track>, Vec<AlbumSummary>), AppError> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok((Vec::new(), Vec::new()));
    }
    let mut url = Url::parse("https://itunes.apple.com/search")
        .map_err(|err| AppError::Upstream(err.to_string()))?;
    {
        let mut pairs = url.query_pairs_mut();
        pairs.append_pair("term", trimmed);
        pairs.append_pair("media", "music");
        pairs.append_pair("entity", "song");
        pairs.append_pair("limit", &limit.to_string());
    }
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|err| AppError::Upstream(format!("iTunes search: {err}")))?;
    if !resp.status().is_success() {
        return Err(AppError::Upstream(format!(
            "iTunes search HTTP {}",
            resp.status()
        )));
    }
    let parsed: ItunesSearchResponse = resp
        .json()
        .await
        .map_err(|err| AppError::Upstream(format!("iTunes search JSON: {err}")))?;

    let mut tracks = Vec::new();
    let mut albums = Vec::new();
    let mut seen_albums = std::collections::HashSet::new();

    for item in parsed.results.unwrap_or_default() {
        let Some(preview) = item.preview_url.filter(|u| !u.trim().is_empty()) else {
            continue;
        };
        let Some(track_id) = item.track_id else {
            continue;
        };
        let title = item
            .track_name
            .unwrap_or_else(|| String::from("Tanpa Judul"));
        let artist = item.artist_name.unwrap_or_else(|| String::from("Artis"));
        let album = item
            .collection_name
            .unwrap_or_else(|| String::from("Single"));
        let artwork = item
            .artwork_url100
            .as_deref()
            .map(upgrade_artwork)
            .unwrap_or_default();
        let duration_sec = item
            .track_time_millis
            .and_then(|ms| u32::try_from(ms / 1000).ok())
            .filter(|&s| s > 0)
            .unwrap_or(30);
        let release_date = item
            .release_date
            .as_deref()
            .map(|d| d.chars().take(10).collect::<String>());

        if let Some(cid) = item.collection_id
            && seen_albums.insert(cid)
            && albums.len() < 8
        {
            albums.push(AlbumSummary {
                id: cid.to_string(),
                title: album.to_owned(),
                artist: artist.to_owned(),
                artwork: artwork.to_owned(),
                source: MusicSource::Apple,
                release_date: release_date.as_deref().map(str::to_owned),
            });
        }

        tracks.push(Track {
            id: format!("apple:{track_id}"),
            title,
            artist,
            artist_id: item.artist_id.map(|id| format!("apple:{id}")),
            album,
            album_id: item.collection_id.map(|id| format!("apple:{id}")),
            artwork,
            audio_url: proxy_audio_path(&normalize_https(&preview)),
            duration_sec,
            stream_kind: StreamKind::Preview,
            source: MusicSource::Apple,
            genre: item.primary_genre_name,
            release_date,
            rank: None,
        });
    }
    Ok((tracks, albums))
}

pub async fn fetch_album(client: &Client, collection_id: &str) -> Result<AlbumDetail, AppError> {
    if !collection_id.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::BadRequest(String::from(
            "ID album Apple tidak valid",
        )));
    }
    let url = format!("https://itunes.apple.com/lookup?id={collection_id}&entity=song");
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|err| AppError::Upstream(format!("iTunes lookup: {err}")))?;
    if !resp.status().is_success() {
        return Err(AppError::Upstream(format!(
            "iTunes lookup HTTP {}",
            resp.status()
        )));
    }
    let parsed: ItunesSearchResponse = resp
        .json()
        .await
        .map_err(|err| AppError::Upstream(format!("iTunes lookup JSON: {err}")))?;

    let items = parsed.results.unwrap_or_default();
    let header_idx = items
        .iter()
        .position(|i| i.wrapper_type.as_deref() == Some("collection"))
        .unwrap_or(0);
    let header = items.get(header_idx).ok_or(AppError::NotFound)?;

    let title = header
        .collection_name
        .as_deref()
        .unwrap_or("Album")
        .to_owned();
    let artist = header.artist_name.as_deref().unwrap_or("Artis").to_owned();
    let artwork = header
        .artwork_url100
        .as_deref()
        .map(upgrade_artwork)
        .unwrap_or_default();
    let release_date = header
        .release_date
        .as_deref()
        .map(|d| d.chars().take(10).collect::<String>());
    let genre = header.primary_genre_name.as_deref().map(str::to_owned);

    let mut tracks = Vec::new();
    for (idx, item) in items
        .into_iter()
        .filter(|i| i.wrapper_type.as_deref() == Some("track"))
        .enumerate()
    {
        let Some(preview) = item.preview_url.filter(|u| !u.trim().is_empty()) else {
            continue;
        };
        let Some(track_id) = item.track_id else {
            continue;
        };
        let duration_sec = item
            .track_time_millis
            .and_then(|ms| u32::try_from(ms / 1000).ok())
            .filter(|&s| s > 0)
            .unwrap_or(30);
        tracks.push(Track {
            id: format!("apple:{track_id}"),
            title: item.track_name.unwrap_or_else(|| String::from("Track")),
            artist: item.artist_name.unwrap_or_else(|| artist.to_owned()),
            artist_id: item.artist_id.map(|id| format!("apple:{id}")),
            album: title.to_owned(),
            album_id: Some(format!("apple:{collection_id}")),
            artwork: item
                .artwork_url100
                .as_deref()
                .map(upgrade_artwork)
                .unwrap_or_else(|| artwork.to_owned()),
            audio_url: proxy_audio_path(&normalize_https(&preview)),
            duration_sec,
            stream_kind: StreamKind::Preview,
            source: MusicSource::Apple,
            genre: item
                .primary_genre_name
                .or_else(|| genre.as_deref().map(str::to_owned)),
            release_date: release_date.as_deref().map(str::to_owned),
            rank: u32::try_from(idx + 1).ok(),
        });
    }

    Ok(AlbumDetail {
        id: collection_id.to_owned(),
        title,
        artist,
        artwork,
        source: MusicSource::Apple,
        release_date,
        genre,
        tracks,
    })
}

#[cfg(test)]
mod tests {
    use super::{extract_itunes_collection_id, upgrade_artwork};

    #[test]
    fn upgrades_thumbnail_dimensions_to_600px() {
        let src = "http://is1-ssl.mzstatic.com/image/thumb/100x100bb.png";
        assert_eq!(
            upgrade_artwork(src),
            "https://is1-ssl.mzstatic.com/image/thumb/600x600bb.png"
        );
    }

    #[test]
    fn extracts_collection_id_from_apple_music_url() {
        let href = "https://music.apple.com/id/album/test-album/id1792345678?uo=2";
        assert_eq!(
            extract_itunes_collection_id(href).as_deref(),
            Some("1792345678")
        );
    }
}
