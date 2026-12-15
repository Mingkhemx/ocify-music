use reqwest::Client;
use serde::Deserialize;
use url::Url;

use crate::error::AppError;
use crate::models::{
    AlbumDetail, AlbumSummary, ArtistDetail, ArtistSummary, MusicSource, StreamKind, Track,
};
use crate::providers::{normalize_https, proxy_audio_path};

#[derive(Debug, Deserialize)]
struct DeezerChartResponse {
    tracks: Option<DeezerList<DeezerTrack>>,
    albums: Option<DeezerList<DeezerAlbumItem>>,
}

#[derive(Debug, Deserialize)]
struct DeezerList<T> {
    data: Option<Vec<T>>,
}

#[derive(Debug, Deserialize)]
struct DeezerTrack {
    id: u64,
    title: Option<String>,
    duration: Option<u32>,
    preview: Option<String>,
    artist: Option<DeezerArtist>,
    album: Option<DeezerAlbumRef>,
}

#[derive(Debug, Deserialize)]
struct DeezerArtist {
    id: u64,
    name: Option<String>,
    picture_medium: Option<String>,
    picture_big: Option<String>,
    nb_fan: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct DeezerAlbumRef {
    id: Option<u64>,
    title: Option<String>,
    cover_medium: Option<String>,
    cover_big: Option<String>,
}

#[derive(Debug, Deserialize)]
struct DeezerAlbumItem {
    id: u64,
    title: Option<String>,
    cover_medium: Option<String>,
    cover_big: Option<String>,
    artist: Option<DeezerArtist>,
}

#[derive(Debug, Deserialize)]
struct DeezerAlbumDetailResp {
    id: Option<u64>,
    title: Option<String>,
    cover_big: Option<String>,
    cover_medium: Option<String>,
    release_date: Option<String>,
    artist: Option<DeezerArtist>,
    tracks: Option<DeezerList<DeezerTrack>>,
}

#[derive(Debug)]
pub struct DeezerChartsBundle {
    pub tracks: Vec<Track>,
    pub albums: Vec<AlbumSummary>,
}

struct AlbumFallback<'a> {
    id: &'a str,
    title: &'a str,
    artwork: &'a str,
}

fn best_image(big: Option<&str>, medium: Option<&str>) -> String {
    big.or(medium).map(normalize_https).unwrap_or_default()
}

pub async fn fetch_charts(client: &Client, limit: usize) -> Result<DeezerChartsBundle, AppError> {
    let url = format!("https://api.deezer.com/chart/0?limit={limit}");
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|err| AppError::Upstream(format!("Deezer chart: {err}")))?;
    if !resp.status().is_success() {
        return Err(AppError::Upstream(format!(
            "Deezer chart HTTP {}",
            resp.status()
        )));
    }
    let parsed: DeezerChartResponse = resp
        .json()
        .await
        .map_err(|err| AppError::Upstream(format!("Deezer chart JSON: {err}")))?;

    let tracks = parsed
        .tracks
        .and_then(|l| l.data)
        .unwrap_or_default()
        .into_iter()
        .enumerate()
        .filter_map(|(idx, item)| map_track(item, None, u32::try_from(idx + 1).ok()))
        .collect();

    let albums = parsed
        .albums
        .and_then(|l| l.data)
        .unwrap_or_default()
        .into_iter()
        .map(|a| AlbumSummary {
            id: a.id.to_string(),
            title: a.title.unwrap_or_else(|| String::from("Album")),
            artist: a
                .artist
                .and_then(|ar| ar.name)
                .unwrap_or_else(|| String::from("Artis")),
            artwork: best_image(a.cover_big.as_deref(), a.cover_medium.as_deref()),
            source: MusicSource::Deezer,
            release_date: None,
        })
        .collect();

    Ok(DeezerChartsBundle { tracks, albums })
}

pub async fn search(
    client: &Client,
    query: &str,
    limit: usize,
) -> Result<(Vec<Track>, Vec<AlbumSummary>, Vec<ArtistSummary>), AppError> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok((Vec::new(), Vec::new(), Vec::new()));
    }
    let mut url = Url::parse("https://api.deezer.com/search")
        .map_err(|err| AppError::Upstream(err.to_string()))?;
    {
        let mut pairs = url.query_pairs_mut();
        pairs.append_pair("q", trimmed);
        pairs.append_pair("limit", &limit.to_string());
    }
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|err| AppError::Upstream(format!("Deezer search: {err}")))?;
    if !resp.status().is_success() {
        return Err(AppError::Upstream(format!(
            "Deezer search HTTP {}",
            resp.status()
        )));
    }
    let parsed: DeezerList<DeezerTrack> = resp
        .json()
        .await
        .map_err(|err| AppError::Upstream(format!("Deezer search JSON: {err}")))?;

    let mut tracks = Vec::new();
    let mut albums = Vec::new();
    let mut artists = Vec::new();
    let mut seen_albums = std::collections::HashSet::new();
    let mut seen_artists = std::collections::HashSet::new();

    for item in parsed.data.unwrap_or_default() {
        if let Some(ref artist) = item.artist
            && seen_artists.insert(artist.id)
            && artists.len() < 8
        {
            artists.push(ArtistSummary {
                id: artist.id.to_string(),
                name: artist.name.as_deref().unwrap_or("Artis").to_owned(),
                image: best_image(
                    artist.picture_big.as_deref(),
                    artist.picture_medium.as_deref(),
                ),
                source: MusicSource::Deezer,
            });
        }
        if let Some(ref album) = item.album
            && let Some(aid) = album.id
            && seen_albums.insert(aid)
            && albums.len() < 8
        {
            let artist_name = item
                .artist
                .as_ref()
                .and_then(|a| a.name.as_deref())
                .unwrap_or("Artis");
            albums.push(AlbumSummary {
                id: aid.to_string(),
                title: album.title.as_deref().unwrap_or("Album").to_owned(),
                artist: artist_name.to_owned(),
                artwork: best_image(album.cover_big.as_deref(), album.cover_medium.as_deref()),
                source: MusicSource::Deezer,
                release_date: None,
            });
        }
        if let Some(track) = map_track(item, None, None) {
            tracks.push(track);
        }
    }
    Ok((tracks, albums, artists))
}

pub async fn fetch_album(client: &Client, album_id: &str) -> Result<AlbumDetail, AppError> {
    if !album_id.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::BadRequest(String::from(
            "ID album Deezer tidak valid",
        )));
    }
    let url = format!("https://api.deezer.com/album/{album_id}");
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|err| AppError::Upstream(format!("Deezer album: {err}")))?;
    if !resp.status().is_success() {
        return Err(AppError::Upstream(format!(
            "Deezer album HTTP {}",
            resp.status()
        )));
    }
    let parsed: DeezerAlbumDetailResp = resp
        .json()
        .await
        .map_err(|err| AppError::Upstream(format!("Deezer album JSON: {err}")))?;
    if parsed.id.is_none() {
        return Err(AppError::NotFound);
    }
    let artwork = best_image(parsed.cover_big.as_deref(), parsed.cover_medium.as_deref());
    let title = parsed.title.unwrap_or_else(|| String::from("Album"));
    let artist = parsed
        .artist
        .and_then(|a| a.name)
        .unwrap_or_else(|| String::from("Artis"));
    let fallback = AlbumFallback {
        id: album_id,
        title: &title,
        artwork: &artwork,
    };

    let tracks = parsed
        .tracks
        .and_then(|t| t.data)
        .unwrap_or_default()
        .into_iter()
        .enumerate()
        .filter_map(|(idx, item)| map_track(item, Some(&fallback), u32::try_from(idx + 1).ok()))
        .collect();

    Ok(AlbumDetail {
        id: album_id.to_owned(),
        title,
        artist,
        artwork,
        source: MusicSource::Deezer,
        release_date: parsed.release_date,
        genre: None,
        tracks,
    })
}

pub async fn fetch_artist(client: &Client, artist_id: &str) -> Result<ArtistDetail, AppError> {
    if !artist_id.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::BadRequest(String::from(
            "ID artis Deezer tidak valid",
        )));
    }
    let info_url = format!("https://api.deezer.com/artist/{artist_id}");
    let top_url = format!("https://api.deezer.com/artist/{artist_id}/top?limit=25");

    let (info_res, top_res) =
        tokio::join!(client.get(&info_url).send(), client.get(&top_url).send());

    let info_resp = info_res.map_err(|err| AppError::Upstream(format!("Deezer artist: {err}")))?;
    if !info_resp.status().is_success() {
        return Err(AppError::NotFound);
    }
    let artist: DeezerArtist = info_resp
        .json()
        .await
        .map_err(|err| AppError::Upstream(format!("Deezer artist JSON: {err}")))?;

    let top_tracks = match top_res {
        Ok(resp) if resp.status().is_success() => resp
            .json::<DeezerList<DeezerTrack>>()
            .await
            .ok()
            .and_then(|l| l.data)
            .unwrap_or_default()
            .into_iter()
            .enumerate()
            .filter_map(|(idx, item)| map_track(item, None, u32::try_from(idx + 1).ok()))
            .collect(),
        _ => Vec::new(),
    };

    Ok(ArtistDetail {
        id: artist.id.to_string(),
        name: artist.name.unwrap_or_else(|| String::from("Artis")),
        image: best_image(
            artist.picture_big.as_deref(),
            artist.picture_medium.as_deref(),
        ),
        fans: artist.nb_fan,
        tracks: top_tracks,
    })
}

fn map_track(
    item: DeezerTrack,
    album_fallback: Option<&AlbumFallback<'_>>,
    rank: Option<u32>,
) -> Option<Track> {
    let preview = item.preview.filter(|p| !p.trim().is_empty())?;
    let title = item.title.unwrap_or_else(|| String::from("Tanpa Judul"));
    let (artist, artist_id) = match item.artist {
        Some(ar) => (
            ar.name.unwrap_or_else(|| String::from("Artis")),
            Some(format!("deezer:{}", ar.id)),
        ),
        None => (String::from("Artis"), None),
    };
    let (album, album_id, artwork) = match item.album {
        Some(al) => (
            al.title.unwrap_or_else(|| String::from("Single")),
            al.id.map(|id| format!("deezer:{id}")),
            best_image(al.cover_big.as_deref(), al.cover_medium.as_deref()),
        ),
        None => match album_fallback {
            Some(fb) => (
                fb.title.to_owned(),
                Some(format!("deezer:{}", fb.id)),
                fb.artwork.to_owned(),
            ),
            None => (String::from("Single"), None, String::new()),
        },
    };

    Some(Track {
        id: format!("deezer:{}", item.id),
        title,
        artist,
        artist_id,
        album,
        album_id,
        artwork,
        audio_url: proxy_audio_path(&normalize_https(&preview)),
        duration_sec: item.duration.unwrap_or(30).max(1),
        stream_kind: StreamKind::Preview,
        source: MusicSource::Deezer,
        genre: None,
        release_date: None,
        rank,
    })
}
