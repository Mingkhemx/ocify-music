use std::collections::{HashMap, HashSet};

use reqwest::Client;

use crate::models::{RecommendationsPayload, Track};
use crate::providers::itunes::ItunesRegion;
use crate::providers::{audius, deezer, itunes, youtube};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum RecommendationBias {
    Mainstream,
    Youtube,
}

pub struct RecommendationRequest<'a> {
    pub artists: &'a [String],
    pub vibe: &'a str,
    pub vibe_query: &'a str,
    pub exclude: &'a HashSet<String>,
    pub seed: usize,
}

pub async fn build_recommendations(
    client: &Client,
    req: &RecommendationRequest<'_>,
) -> RecommendationsPayload {
    let has_personal =
        !req.artists.is_empty() || !req.vibe.is_empty() || !req.vibe_query.is_empty();
    if !has_personal {
        let (id_res, gl_res, dz_res) = tokio::join!(
            itunes::fetch_top_songs(client, ItunesRegion::Indonesia, 12),
            itunes::fetch_top_songs(client, ItunesRegion::Global, 10),
            deezer::fetch_charts(client, 10),
        );
        let id_list: Vec<Track> = id_res.unwrap_or_default().into_iter().skip(1).collect();
        let gl_list = gl_res.unwrap_or_default();
        let dz_list = dz_res.map(|b| b.tracks).unwrap_or_default();
        let interleaved = interleave_track_lists(vec![id_list, gl_list, dz_list]);
        let tracks = curate_pool(interleaved, req.exclude, req.seed);
        return RecommendationsPayload {
            personalized: false,
            tracks,
        };
    }

    let bias = if matches!(req.vibe, "dj" | "koplo" | "phonk" | "acoustic") {
        RecommendationBias::Youtube
    } else {
        RecommendationBias::Mainstream
    };
    let primary_artist = req.artists.first().map(String::as_str).unwrap_or_default();
    let secondary_artist = req.artists.get(1).map(String::as_str).unwrap_or_default();
    let discovery_query = if !req.vibe_query.is_empty() {
        req.vibe_query
    } else if !req.vibe.is_empty() {
        req.vibe
    } else {
        ""
    };

    let (r1, r2, r3, r4) = tokio::join!(
        fetch_artist_candidates(client, primary_artist, bias),
        fetch_artist_candidates(client, secondary_artist, bias),
        fetch_vibe_candidates(client, discovery_query, bias),
        async {
            if !discovery_query.is_empty() {
                audius::search_tracks(client, discovery_query, 6)
                    .await
                    .unwrap_or_default()
            } else {
                Vec::new()
            }
        }
    );

    let mut lists = vec![r1, r2, r3, r4];
    let total_so_far: usize = lists.iter().map(Vec::len).sum();
    if total_so_far < 6 && !primary_artist.is_empty() {
        let fallback_yt = youtube::search_tracks(client, primary_artist, 10)
            .await
            .unwrap_or_default();
        lists.push(fallback_yt);
    }

    let interleaved = interleave_track_lists(lists);
    let tracks = curate_pool(interleaved, req.exclude, req.seed);
    RecommendationsPayload {
        personalized: true,
        tracks,
    }
}

async fn fetch_artist_candidates(
    client: &Client,
    artist: &str,
    bias: RecommendationBias,
) -> Vec<Track> {
    if artist.is_empty() {
        return Vec::new();
    }
    if bias == RecommendationBias::Youtube {
        youtube::search_tracks(client, artist, 10)
            .await
            .unwrap_or_default()
    } else {
        let (dz, it) = tokio::join!(
            deezer::search(client, artist, 10),
            itunes::search_tracks(client, artist, 10)
        );
        interleave_track_lists(vec![
            dz.map(|(t, _, _)| t).unwrap_or_default(),
            it.map(|(t, _)| t).unwrap_or_default(),
        ])
    }
}

async fn fetch_vibe_candidates(
    client: &Client,
    query: &str,
    bias: RecommendationBias,
) -> Vec<Track> {
    if query.is_empty() {
        return Vec::new();
    }
    if bias == RecommendationBias::Youtube {
        youtube::search_tracks(client, query, 12)
            .await
            .unwrap_or_default()
    } else {
        let (dz, it) = tokio::join!(
            deezer::search(client, query, 10),
            itunes::search_tracks(client, query, 10)
        );
        interleave_track_lists(vec![
            dz.map(|(t, _, _)| t).unwrap_or_default(),
            it.map(|(t, _)| t).unwrap_or_default(),
        ])
    }
}

fn interleave_track_lists(lists: Vec<Vec<Track>>) -> Vec<Track> {
    let mut iters: Vec<_> = lists.into_iter().map(Vec::into_iter).collect();
    let mut out = Vec::new();
    loop {
        let mut progressed = false;
        for iter in &mut iters {
            if let Some(track) = iter.next() {
                out.push(track);
                progressed = true;
            }
        }
        if !progressed {
            break;
        }
    }
    out
}

fn curate_pool(candidates: Vec<Track>, exclude: &HashSet<String>, seed: usize) -> Vec<Track> {
    let mut seen = HashSet::new();
    let mut fresh = Vec::new();
    let mut fallback = Vec::new();

    for track in candidates {
        let key = format!(
            "{}::{}",
            track.title.trim().to_ascii_lowercase(),
            track.artist.trim().to_ascii_lowercase()
        );
        if !seen.insert(key) {
            continue;
        }
        if exclude.contains(&track.id) {
            fallback.push(track);
        } else {
            fresh.push(track);
        }
    }

    fresh.sort_by_key(|t| usize::from(t.artwork.is_empty()));

    let mut artist_counts: HashMap<String, usize> = HashMap::new();
    let mut diverse = Vec::new();
    let mut overflow = Vec::new();
    for track in fresh {
        let a_key = track.artist.trim().to_ascii_lowercase();
        let entry = artist_counts.entry(a_key).or_insert(0);
        if *entry < 2 {
            *entry += 1;
            diverse.push(track);
        } else {
            overflow.push(track);
        }
    }

    let mut ordered = diverse;
    ordered.extend(overflow);
    ordered.extend(fallback);

    if ordered.len() > 4 && seed > 0 {
        let shift = seed.saturating_mul(4) % ordered.len();
        ordered.rotate_left(shift);
    }
    ordered.truncate(12);
    ordered
}
