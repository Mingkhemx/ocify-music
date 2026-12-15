pub mod audius;
pub mod deezer;
pub mod itunes;
pub mod lyrics;
pub mod youtube;
pub mod ytdlp;

use url::Url;

/// Builds a same-origin proxy path so Web Audio API filters work without CORS errors.
pub fn proxy_audio_path(raw_url: &str) -> String {
    let mut encoded = url::form_urlencoded::Serializer::new(String::new());
    encoded.append_pair("url", raw_url);
    format!("/api/proxy/audio?{}", encoded.finish())
}

pub fn normalize_https(raw: &str) -> String {
    if let Ok(mut parsed) = Url::parse(raw) {
        if parsed.scheme() == "http" {
            let _ = parsed.set_scheme("https");
        }
        return parsed.to_string();
    }
    raw.to_owned()
}
