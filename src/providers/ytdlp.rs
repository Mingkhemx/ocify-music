use std::process::{Command, Stdio};
use std::time::Duration;

use serde::Deserialize;

use crate::error::AppError;

const YTDLP_TIMEOUT: Duration = Duration::from_secs(25);
const FORMAT_SELECTOR: &str = "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio/best";

#[derive(Debug, Clone)]
pub struct ResolvedStream {
    pub video_id: String,
    pub upstream_url: String,
    pub content_type: String,
    pub user_agent: Option<String>,
    pub duration_sec: u32,
    pub matched_title: String,
}

#[derive(Debug, Deserialize)]
struct YtDlpRoot {
    entries: Option<Vec<YtDlpEntry>>,
    id: Option<String>,
    title: Option<String>,
    url: Option<String>,
    ext: Option<String>,
    duration: Option<f64>,
    http_headers: Option<YtDlpHeaders>,
}

#[derive(Debug, Deserialize)]
struct YtDlpEntry {
    id: Option<String>,
    title: Option<String>,
    url: Option<String>,
    ext: Option<String>,
    duration: Option<f64>,
    http_headers: Option<YtDlpHeaders>,
}

#[derive(Debug, Deserialize)]
struct YtDlpHeaders {
    #[serde(rename = "User-Agent")]
    user_agent: Option<String>,
}

pub fn is_valid_video_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 32
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

pub fn build_search_query(artist: &str, title: &str) -> String {
    let clean_title = strip_title_noise(title);
    let clean_artist = artist.trim();
    if clean_artist.is_empty() {
        format!("ytsearch1:{clean_title} official audio")
    } else {
        format!("ytsearch1:{clean_artist} - {clean_title} official audio")
    }
}

fn strip_title_noise(title: &str) -> String {
    let trimmed = title.trim();
    for marker in [" - Remastered", " (Remastered", " [Remastered"] {
        if let Some((head, _)) = trimmed.split_once(marker) {
            return head.trim().to_owned();
        }
    }
    trimmed.to_owned()
}

fn content_type_for_ext(ext: Option<&str>) -> String {
    match ext.unwrap_or_default().to_ascii_lowercase().as_str() {
        "m4a" | "mp4" => String::from("audio/mp4"),
        "webm" => String::from("audio/webm"),
        "opus" | "ogg" => String::from("audio/ogg"),
        "mp3" => String::from("audio/mpeg"),
        _ => String::from("audio/mp4"),
    }
}

fn parse_duration_sec(raw: Option<f64>) -> u32 {
    let Some(val) = raw.filter(|v| v.is_finite() && *v > 0.0) else {
        return 0;
    };
    let clamped = val.clamp(1.0, 86_400.0);
    format!("{clamped:.0}").parse::<u32>().unwrap_or(0)
}

pub async fn resolve_full_audio(artist: &str, title: &str) -> Result<ResolvedStream, AppError> {
    if title.trim().is_empty() {
        return Err(AppError::BadRequest(String::from("judul lagu wajib diisi")));
    }
    let query = build_search_query(artist, title);
    run_ytdlp_target(query, title).await
}

pub async fn resolve_by_video_id(
    video_id: &str,
    fallback_title: &str,
) -> Result<ResolvedStream, AppError> {
    if !is_valid_video_id(video_id) {
        return Err(AppError::BadRequest(String::from(
            "ID video YouTube tidak valid",
        )));
    }
    let target = format!("https://www.youtube.com/watch?v={video_id}");
    run_ytdlp_target(target, fallback_title).await
}

async fn run_ytdlp_target(target: String, fallback_title: &str) -> Result<ResolvedStream, AppError> {
    let output = tokio::time::timeout(
        YTDLP_TIMEOUT,
        tokio::task::spawn_blocking(move || {
            Command::new("yt-dlp")
                .arg("--force-ipv4")
                .arg("--no-playlist")
                .arg("--no-warnings")
                .arg("--dump-single-json")
                .arg("-f")
                .arg(FORMAT_SELECTOR)
                .arg(&target)
                .stdin(Stdio::null())
                .stdout(Stdio::piped())
                .stderr(Stdio::piped())
                .output()
        }),
    )
    .await
    .map_err(|_| AppError::Upstream(String::from("yt-dlp melewati batas waktu")))?
    .map_err(|err| AppError::Upstream(format!("worker yt-dlp gagal: {err}")))?
    .map_err(|err| AppError::Upstream(format!("gagal menjalankan yt-dlp: {err}")))?;

    if !output.status.success() {
        return Err(AppError::Upstream(String::from(
            "yt-dlp tidak menemukan stream audio",
        )));
    }

    let parsed: YtDlpRoot = serde_json::from_slice(&output.stdout)
        .map_err(|err| AppError::Upstream(format!("output JSON yt-dlp tidak valid: {err}")))?;

    let entry = parsed
        .entries
        .and_then(|mut list| list.drain(..).next())
        .unwrap_or(YtDlpEntry {
            id: parsed.id,
            title: parsed.title,
            url: parsed.url,
            ext: parsed.ext,
            duration: parsed.duration,
            http_headers: parsed.http_headers,
        });

    let video_id = entry
        .id
        .filter(|id| is_valid_video_id(id))
        .ok_or(AppError::NotFound)?;
    let upstream_url = entry
        .url
        .filter(|u| u.starts_with("https://"))
        .ok_or(AppError::NotFound)?;
    let content_type = content_type_for_ext(entry.ext.as_deref());
    let user_agent = entry.http_headers.and_then(|h| h.user_agent);
    let duration_sec = parse_duration_sec(entry.duration);
    let matched_title = entry.title.unwrap_or_else(|| fallback_title.trim().to_owned());

    Ok(ResolvedStream {
        video_id,
        upstream_url,
        content_type,
        user_agent,
        duration_sec,
        matched_title,
    })
}

#[cfg(test)]
mod tests {
    use super::{build_search_query, is_valid_video_id, parse_duration_sec};

    #[test]
    fn builds_clean_official_audio_query() {
        assert_eq!(
            build_search_query("Raim Laode", "Iqro' (Remastered 2026)"),
            "ytsearch1:Raim Laode - Iqro' official audio"
        );
    }

    #[test]
    fn validates_youtube_video_ids() {
        assert!(is_valid_video_id("M7oZR-MTEZs"));
        assert!(!is_valid_video_id("../evil"));
        assert!(!is_valid_video_id(""));
    }

    #[test]
    fn converts_float_duration_safely() {
        assert_eq!(parse_duration_sec(Some(233.4)), 233);
        assert_eq!(parse_duration_sec(Some(-5.0)), 0);
        assert_eq!(parse_duration_sec(None), 0);
    }
}
