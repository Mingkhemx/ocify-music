use reqwest::Client;
use serde::Deserialize;
use url::Url;

use crate::error::AppError;
use crate::models::{LyricLine, LyricsPayload};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrcLibRecord {
    synced_lyrics: Option<String>,
    plain_lyrics: Option<String>,
}

pub async fn fetch_lyrics(
    client: &Client,
    artist: &str,
    title: &str,
    duration_sec: Option<u32>,
) -> Result<LyricsPayload, AppError> {
    let clean_title = clean_track_title(title);
    let clean_artist = artist.trim();
    if clean_title.is_empty() {
        return Ok(empty_lyrics());
    }

    if let Ok(mut get_url) = Url::parse("https://lrclib.net/api/get") {
        {
            let mut pairs = get_url.query_pairs_mut();
            pairs.append_pair("track_name", &clean_title);
            if !clean_artist.is_empty() {
                pairs.append_pair("artist_name", clean_artist);
            }
            if let Some(dur) = duration_sec.filter(|&d| d > 35) {
                pairs.append_pair("duration", &dur.to_string());
            }
        }
        if let Ok(resp) = client.get(get_url).send().await
            && resp.status().is_success()
            && let Ok(record) = resp.json::<LrcLibRecord>().await
        {
            let payload = record_to_payload(record);
            if payload.found {
                return Ok(payload);
            }
        }
    }

    let mut search_url = Url::parse("https://lrclib.net/api/search")
        .map_err(|err| AppError::Upstream(err.to_string()))?;
    {
        let mut pairs = search_url.query_pairs_mut();
        let query = if clean_artist.is_empty() {
            clean_title
        } else {
            format!("{clean_title} {clean_artist}")
        };
        pairs.append_pair("q", &query);
    }

    let resp = client
        .get(search_url)
        .send()
        .await
        .map_err(|err| AppError::Upstream(format!("LRCLIB: {err}")))?;
    if !resp.status().is_success() {
        return Ok(empty_lyrics());
    }
    let records: Vec<LrcLibRecord> = resp.json().await.unwrap_or_default();
    let best = records
        .iter()
        .find(|r| {
            r.synced_lyrics
                .as_deref()
                .is_some_and(|s| !s.trim().is_empty())
        })
        .or_else(|| {
            records.iter().find(|r| {
                r.plain_lyrics
                    .as_deref()
                    .is_some_and(|s| !s.trim().is_empty())
            })
        });

    match best {
        Some(record) => Ok(record_to_payload(LrcLibRecord {
            synced_lyrics: record.synced_lyrics.clone(),
            plain_lyrics: record.plain_lyrics.clone(),
        })),
        None => Ok(empty_lyrics()),
    }
}

fn empty_lyrics() -> LyricsPayload {
    LyricsPayload {
        found: false,
        synced: Vec::new(),
        plain: None,
        source: None,
    }
}

fn record_to_payload(record: LrcLibRecord) -> LyricsPayload {
    let synced = record
        .synced_lyrics
        .as_deref()
        .map(parse_lrc)
        .unwrap_or_default();
    let plain = record.plain_lyrics.filter(|p| !p.trim().is_empty());
    let found = !synced.is_empty() || plain.is_some();
    LyricsPayload {
        found,
        synced,
        plain,
        source: if found {
            Some(String::from("LRCLIB"))
        } else {
            None
        },
    }
}

/// Strips parenthetical feat/remaster suffixes that frequently prevent exact LRCLIB matches.
fn clean_track_title(title: &str) -> String {
    let trimmed = title.trim();
    for marker in [
        " (feat.",
        " (Feat.",
        " [feat.",
        " - Remastered",
        " (Remastered",
    ] {
        if let Some((head, _)) = trimmed.split_once(marker) {
            return head.trim().to_owned();
        }
    }
    trimmed.to_owned()
}

pub fn parse_lrc(raw: &str) -> Vec<LyricLine> {
    let mut lines = Vec::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        let Some(rest) = trimmed.strip_prefix('[') else {
            continue;
        };
        let Some((stamp, text)) = rest.split_once(']') else {
            continue;
        };
        let Some(time_ms) = parse_lrc_timestamp(stamp) else {
            continue;
        };
        let cleaned = text.trim();
        if !cleaned.is_empty() {
            lines.push(LyricLine {
                time_ms,
                text: cleaned.to_owned(),
            });
        }
    }
    lines.sort_by_key(|line| line.time_ms);
    lines
}

fn parse_lrc_timestamp(stamp: &str) -> Option<u64> {
    let (min_str, sec_part) = stamp.split_once(':')?;
    let mins: u64 = min_str.trim().parse().ok()?;
    let (sec_str, frac_str) = sec_part.split_once('.').unwrap_or((sec_part, "0"));
    let secs: u64 = sec_str.trim().parse().ok()?;
    let frac_trimmed = frac_str.trim();
    let frac_ms: u64 = match frac_trimmed.len() {
        0 => 0,
        1 => frac_trimmed.parse::<u64>().ok()? * 100,
        2 => frac_trimmed.parse::<u64>().ok()? * 10,
        _ => frac_trimmed.get(..3)?.parse::<u64>().ok()?,
    };
    Some(mins * 60_000 + secs * 1_000 + frac_ms)
}

#[cfg(test)]
mod tests {
    use super::{clean_track_title, parse_lrc};

    #[test]
    fn parses_synced_lrc_timestamps_in_order() {
        let sample = "[00:12.50] First line\n[01:05.125] Second line\n[ti:Meta]\n";
        let parsed = parse_lrc(sample);
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[0].time_ms, 12_500);
        assert_eq!(parsed[0].text, "First line");
        assert_eq!(parsed[1].time_ms, 65_125);
    }

    #[test]
    fn strips_feature_suffix_for_lookup() {
        assert_eq!(clean_track_title("Night Drive (feat. Aria)"), "Night Drive");
    }
}
