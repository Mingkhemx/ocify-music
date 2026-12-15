use reqwest::Client;
use serde_json::Value;
use url::Url;

use crate::error::AppError;
use crate::models::{MusicSource, StreamKind, Track};
use crate::providers::ytdlp::is_valid_video_id;

const YT_WEB_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

pub struct YoutubeCategory {
    pub slug: &'static str,
    pub label: &'static str,
    pub query: &'static str,
}

pub const YOUTUBE_CATEGORIES: &[YoutubeCategory] = &[
    YoutubeCategory {
        slug: "dj-viral",
        label: "DJ Viral TikTok",
        query: "DJ Viral TikTok Indonesia Terbaru 2026 Full Bass",
    },
    YoutubeCategory {
        slug: "dj-remix",
        label: "DJ Remix Full Bass",
        query: "DJ Remix Jedag Jedug Full Bass Terbaru",
    },
    YoutubeCategory {
        slug: "dj-slow",
        label: "DJ Slow Bass",
        query: "DJ Slow Bass Santai Viral Terbaru",
    },
    YoutubeCategory {
        slug: "koplo",
        label: "Dangdut Koplo",
        query: "Dangdut Koplo Viral Terbaru Official",
    },
    YoutubeCategory {
        slug: "pop-id",
        label: "Pop Indonesia",
        query: "Lagu Pop Indonesia Terbaru 2026 Official Audio",
    },
    YoutubeCategory {
        slug: "kpop",
        label: "K-Pop Hits",
        query: "K-Pop Hits 2026 Official Audio",
    },
    YoutubeCategory {
        slug: "phonk",
        label: "Phonk & Drift",
        query: "Brazilian Phonk Drift Slowed Reverb Mix",
    },
    YoutubeCategory {
        slug: "edm",
        label: "EDM & Club",
        query: "EDM Club House Festival Remix 2026",
    },
    YoutubeCategory {
        slug: "acoustic",
        label: "Acoustic & Cover",
        query: "Acoustic Cover Indonesia Santai Terbaru",
    },
    YoutubeCategory {
        slug: "lofi",
        label: "Lo-Fi & Chill",
        query: "Lo-Fi Hip Hop Chill Study Beats",
    },
    YoutubeCategory {
        slug: "indie",
        label: "Indie & Rock ID",
        query: "Lagu Indie Rock Indonesia Populer",
    },
    YoutubeCategory {
        slug: "hiphop",
        label: "Hip-Hop & R&B",
        query: "Hip-Hop R&B Hits 2026 Official Audio",
    },
];

pub fn resolve_category(slug: Option<&str>) -> &'static YoutubeCategory {
    let target = slug.unwrap_or("dj-viral").trim();
    YOUTUBE_CATEGORIES
        .iter()
        .find(|cat| cat.slug.eq_ignore_ascii_case(target))
        .unwrap_or(&YOUTUBE_CATEGORIES[0])
}

pub async fn fetch_category(
    client: &Client,
    slug: Option<&str>,
    limit: usize,
) -> Result<(&'static YoutubeCategory, Vec<Track>), AppError> {
    let category = resolve_category(slug);
    let tracks = search_tracks(client, category.query, limit).await?;
    Ok((category, tracks))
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

    let mut url = Url::parse("https://www.youtube.com/results")
        .map_err(|err| AppError::Upstream(err.to_string()))?;
    url.query_pairs_mut().append_pair("search_query", trimmed);

    let resp = client
        .get(url)
        .header(reqwest::header::USER_AGENT, YT_WEB_UA)
        .header(reqwest::header::ACCEPT_LANGUAGE, "en-US,en;q=0.9")
        .send()
        .await
        .map_err(|err| AppError::Upstream(format!("YouTube search: {err}")))?;
    if !resp.status().is_success() {
        return Err(AppError::Upstream(format!(
            "YouTube search HTTP {}",
            resp.status()
        )));
    }
    let html = resp
        .text()
        .await
        .map_err(|err| AppError::Upstream(format!("YouTube HTML: {err}")))?;

    let json_slice = extract_initial_data_json(&html)
        .ok_or_else(|| AppError::Upstream(String::from("data pencarian YouTube tidak ditemukan")))?;
    let root: Value = serde_json::from_str(json_slice)
        .map_err(|err| AppError::Upstream(format!("YouTube JSON: {err}")))?;

    Ok(parse_search_results(&root, limit))
}

fn extract_initial_data_json(html: &str) -> Option<&str> {
    let marker = "var ytInitialData = ";
    let start = html.find(marker).map(|i| i + marker.len())?;
    let tail = html.get(start..)?;
    if !tail.starts_with('{') {
        return None;
    }

    let mut depth: usize = 0;
    let mut in_str = false;
    let mut escaped = false;

    for (idx, ch) in tail.char_indices() {
        if in_str {
            if escaped {
                escaped = false;
            } else if ch == '\\' {
                escaped = true;
            } else if ch == '"' {
                in_str = false;
            }
            continue;
        }
        match ch {
            '"' => in_str = true,
            '{' => depth += 1,
            '}' => {
                depth = depth.saturating_sub(1);
                if depth == 0 {
                    return tail.get(..=idx);
                }
            }
            _ => {}
        }
    }
    None
}

fn parse_search_results(root: &Value, limit: usize) -> Vec<Track> {
    let sections = root
        .pointer("/contents/twoColumnSearchResultsRenderer/primaryContents/sectionListRenderer/contents")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);

    let mut tracks = Vec::new();
    for section in sections {
        let items = section
            .pointer("/itemSectionRenderer/contents")
            .and_then(Value::as_array)
            .map(Vec::as_slice)
            .unwrap_or(&[]);
        for item in items {
            let Some(video) = item.get("videoRenderer") else {
                continue;
            };
            if let Some(track) = parse_video_renderer(video, tracks.len() + 1) {
                tracks.push(track);
                if tracks.len() >= limit {
                    return tracks;
                }
            }
        }
    }
    tracks
}

fn parse_video_renderer(video: &Value, rank_num: usize) -> Option<Track> {
    let video_id = video.get("videoId").and_then(Value::as_str)?;
    if !is_valid_video_id(video_id) {
        return None;
    }

    let dur_text = video
        .pointer("/lengthText/simpleText")
        .and_then(Value::as_str)?;
    let duration_sec = parse_clock_duration(dur_text)?;
    if duration_sec < 20 {
        return None;
    }

    let title = collect_runs(video.pointer("/title/runs"))?;
    let artist = collect_runs(video.pointer("/ownerText/runs"))
        .or_else(|| collect_runs(video.pointer("/longBylineText/runs")))
        .unwrap_or_else(|| String::from("YouTube Music"));

    // Use 16:9 mqdefault thumbnails so square cards stay edge-to-edge without black letterbox bars.
    let artwork = format!("https://i.ytimg.com/vi/{video_id}/mqdefault.jpg");

    Some(Track {
        id: format!("yt:{video_id}"),
        title,
        artist,
        artist_id: None,
        album: String::from("YouTube Music"),
        album_id: None,
        artwork,
        audio_url: format!("/api/stream/yt/{video_id}"),
        duration_sec,
        stream_kind: StreamKind::Full,
        source: MusicSource::Youtube,
        genre: Some(String::from("YouTube")),
        release_date: None,
        rank: u32::try_from(rank_num).ok(),
    })
}

fn collect_runs(node: Option<&Value>) -> Option<String> {
    let runs = node?.as_array()?;
    let mut out = String::new();
    for run in runs {
        if let Some(text) = run.get("text").and_then(Value::as_str) {
            out.push_str(text);
        }
    }
    let trimmed = out.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_owned())
    }
}

/// Parses YouTube duration strings like `4:12`, `43.30`, or `1:46:59` into seconds.
pub fn parse_clock_duration(raw: &str) -> Option<u32> {
    let parts: Vec<u32> = raw
        .trim()
        .split([':', '.'])
        .filter(|s| !s.is_empty())
        .map(|seg| seg.trim().parse::<u32>().ok())
        .collect::<Option<Vec<_>>>()?;

    match parts.as_slice() {
        [mins, secs] => mins.checked_mul(60)?.checked_add(*secs),
        [hours, mins, secs] => hours
            .checked_mul(3600)?
            .checked_add(mins.checked_mul(60)?)?
            .checked_add(*secs),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::{extract_initial_data_json, parse_clock_duration};

    #[test]
    fn parses_colon_and_dot_durations() {
        assert_eq!(parse_clock_duration("4:12"), Some(252));
        assert_eq!(parse_clock_duration("43.30"), Some(2610));
        assert_eq!(parse_clock_duration("1:46:59"), Some(6419));
        assert_eq!(parse_clock_duration("LIVE"), None);
    }

    #[test]
    fn extracts_balanced_initial_data_object() {
        let html = r#"<script>var ytInitialData = {"a":{"b":"}"},"c":1};</script>"#;
        assert_eq!(
            extract_initial_data_json(html),
            Some(r#"{"a":{"b":"}"},"c":1}"#)
        );
    }
}
