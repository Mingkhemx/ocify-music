import { handleCloudRoute, isDatabaseConfigured } from "./db.mjs";

const AUDIUS_HOSTS = [
  "https://discoveryprovider.audius.co",
  "https://discoveryprovider2.audius.co",
  "https://discoveryprovider3.audius.co",
];

const APP_NAME = "ocify";

const ALLOWED_AUDIO_SUFFIXES = [
  "audius.co",
  "dzcdn.net",
  "itunes.apple.com",
  "mzstatic.com",
  "audio-ssl.itunes.apple.com",
];

const USER_AGENT = "OcifyMusic/0.1 (+https://vercel.app)";
const YT_WEB_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const YT_VISION_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const YT_IOS_UA =
  "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";
const YT_VR_UA =
  "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip";
const YT_STREAM_CACHE = new Map();
const YT_STREAM_TTL_MS = 10 * 60 * 1000;
const YT_CHUNK_BYTES = 1572864; // 1.5 MB per HTTP 206 range chunk (well under Vercel 4.5 MB limit)
let ytDatacenterBlockedUntil = 0;
let ytVisitorCache = { id: "", expiresAt: 0 };

async function getYoutubeVisitorId() {
  if (ytVisitorCache.id && ytVisitorCache.expiresAt > Date.now()) {
    return ytVisitorCache.id;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const resp = await fetch("https://www.youtube.com/sw.js_data", {
      signal: controller.signal,
      headers: { "User-Agent": YT_VISION_UA },
    });
    if (!resp.ok) return "";
    const text = await resp.text();
    const m = text.match(/"(Cg[A-Za-z0-9_%-]{20,})"/);
    if (m && m[1]) {
      ytVisitorCache = { id: m[1], expiresAt: Date.now() + 60 * 60 * 1000 };
      return m[1];
    }
  } catch {
    // Ignore transient visitor fetch failures.
  } finally {
    clearTimeout(timer);
  }
  return "";
}

async function fetchInnerTubeAudio(videoId, client, userAgent, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2400);
  try {
    const resp = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "User-Agent": userAgent,
        ...extraHeaders,
      },
      body: JSON.stringify({
        videoId,
        context: { client },
        contentCheckOk: true,
        racyCheckOk: true,
      }),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const status = data?.playabilityStatus?.status;
    if (status === "LOGIN_REQUIRED") {
      ytDatacenterBlockedUntil = Date.now() + 5 * 60 * 1000;
      return null;
    }
    if (status !== "OK") return null;
    const formats = (data?.streamingData?.adaptiveFormats || []).filter(
      (f) => f && typeof f.url === "string" && (f.mimeType || "").startsWith("audio/mp4")
    );
    if (formats.length === 0) return null;
    formats.sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
    const best = formats[0];
    return {
      url: best.url,
      userAgent,
      mimeType: (best.mimeType || "audio/mp4").split(";")[0],
      contentLength: Number(best.contentLength) || 0,
      durationSec: Number(data?.videoDetails?.lengthSeconds) || 0,
      title: data?.videoDetails?.title || "",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveYoutubeDirectAudio(videoId, allowSkipIfBlocked = false) {
  if (!isValidVideoId(videoId)) return null;
  const cached = YT_STREAM_CACHE.get(videoId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  if (allowSkipIfBlocked && Date.now() < ytDatacenterBlockedUntil) {
    return null;
  }
  const visitorId = await getYoutubeVisitorId();
  if (visitorId) {
    const visionResult = await fetchInnerTubeAudio(
      videoId,
      {
        clientName: "VISIONOS",
        clientVersion: "1.02",
        deviceMake: "Apple",
        deviceModel: "RealityDevice17,1",
        userAgent: YT_VISION_UA,
        osName: "visionOS",
        osVersion: "26.5.23O471",
        hl: "en",
        timeZone: "UTC",
        utcOffsetMinutes: 0,
      },
      YT_VISION_UA,
      {
        "X-Youtube-Client-Name": "101",
        "X-Youtube-Client-Version": "1.02",
        Origin: "https://www.youtube.com",
        "X-Goog-Visitor-Id": visitorId,
      }
    );
    if (visionResult) {
      YT_STREAM_CACHE.set(videoId, { data: visionResult, expiresAt: Date.now() + YT_STREAM_TTL_MS });
      return visionResult;
    }
  }
  return null;
}

const YOUTUBE_CATEGORIES = [
  { slug: "dj-viral", label: "DJ Viral TikTok", query: "DJ Viral TikTok Indonesia Terbaru 2026 Full Bass" },
  { slug: "dj-remix", label: "DJ Remix Full Bass", query: "DJ Remix Jedag Jedug Full Bass Terbaru" },
  { slug: "dj-slow", label: "DJ Slow Bass", query: "DJ Slow Bass Santai Viral Terbaru" },
  { slug: "koplo", label: "Dangdut Koplo", query: "Dangdut Koplo Viral Terbaru Official" },
  { slug: "pop-id", label: "Pop Indonesia", query: "Lagu Pop Indonesia Terbaru 2026 Official Audio" },
  { slug: "kpop", label: "K-Pop Hits", query: "K-Pop Hits 2026 Official Audio" },
  { slug: "phonk", label: "Phonk & Drift", query: "Brazilian Phonk Drift Slowed Reverb Mix" },
  { slug: "edm", label: "EDM & Club", query: "EDM Club House Festival Remix 2026" },
  { slug: "acoustic", label: "Acoustic & Cover", query: "Acoustic Cover Indonesia Santai Terbaru" },
  { slug: "lofi", label: "Lo-Fi & Chill", query: "Lo-Fi Hip Hop Chill Study Beats" },
  { slug: "indie", label: "Indie & Rock ID", query: "Lagu Indie Rock Indonesia Populer" },
  { slug: "hiphop", label: "Hip-Hop & R&B", query: "Hip-Hop R&B Hits 2026 Official Audio" },
];

function isValidVideoId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_-]{4,32}$/.test(id);
}

function parseClockDuration(raw) {
  const parts = String(raw || "")
    .trim()
    .split(/[:.]/)
    .filter(Boolean)
    .map((s) => Number(s));
  if (parts.some((n) => !Number.isInteger(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function extractInitialDataJson(html) {
  const marker = "var ytInitialData = ";
  const startIdx = html.indexOf(marker);
  if (startIdx < 0) return null;
  const start = startIdx + marker.length;
  if (html[start] !== "{") return null;

  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return html.slice(start, i + 1);
    }
  }
  return null;
}

function collectRuns(runs) {
  if (!Array.isArray(runs)) return "";
  return runs.map((r) => r?.text || "").join("").trim();
}

async function searchYoutubeTracks(query, limit = 20) {
  const trimmed = (query || "").trim();
  if (!trimmed) return [];
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(trimmed)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  let html = "";
  try {
    const resp = await fetch(url, {
      headers: { "User-Agent": YT_WEB_UA, "Accept-Language": "en-US,en;q=0.9" },
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(`YouTube HTTP ${resp.status}`);
    html = await resp.text();
  } finally {
    clearTimeout(timer);
  }

  const rawJson = extractInitialDataJson(html);
  if (!rawJson) return [];
  const root = JSON.parse(rawJson);
  const sections =
    root?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
      ?.contents || [];

  const tracks = [];
  for (const sec of sections) {
    const items = sec?.itemSectionRenderer?.contents || [];
    for (const item of items) {
      const v = item?.videoRenderer;
      if (!v || !isValidVideoId(v.videoId)) continue;
      const durationSec = parseClockDuration(v.lengthText?.simpleText);
      if (durationSec < 20) continue;
      const title = collectRuns(v.title?.runs);
      if (!title) continue;
      const artist =
        collectRuns(v.ownerText?.runs) ||
        collectRuns(v.longBylineText?.runs) ||
        "Ocify Audio";
      tracks.push({
        id: `yt:${v.videoId}`,
        title,
        artist,
        artist_id: null,
        album: "",
        album_id: null,
        artwork: `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`,
        audio_url: `/api/stream/yt/${encodeURIComponent(v.videoId)}`,
        duration_sec: durationSec,
        stream_kind: "full",
        source: "youtube",
        genre: "YouTube",
        release_date: null,
        rank: tracks.length + 1,
      });
      if (tracks.length >= limit) return tracks;
    }
  }
  return tracks;
}

async function fetchYoutubeCategory(slug, limit = 24) {
  const target = (slug || "dj-viral").trim().toLowerCase();
  const category =
    YOUTUBE_CATEGORIES.find((c) => c.slug === target) || YOUTUBE_CATEGORIES[0];
  const tracks = await searchYoutubeTracks(category.query, limit);
  return { category, tracks };
}

function normalizeHttps(raw) {
  const trimmed = (raw || "").trim();
  if (trimmed.startsWith("http://")) {
    return `https://${trimmed.slice(7)}`;
  }
  return trimmed;
}

function proxyAudioPath(url) {
  return `/api/proxy/audio?url=${encodeURIComponent(url)}`;
}

function upgradeAppleArtwork(url) {
  const https = normalizeHttps(url);
  for (const suffix of ["100x100bb", "170x170bb", "60x60bb", "55x55bb"]) {
    if (https.includes(suffix)) {
      return https.replace(suffix, "600x600bb");
    }
  }
  return https;
}

function isAllowedAudioUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    const ok = ALLOWED_AUDIO_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
    return ok ? parsed : null;
  } catch {
    return null;
  }
}

function isValidAudiusId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

async function fetchJson(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

function mapAudiusTracks(items) {
  const tracks = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item || item.is_streamable === false) continue;
    const title = (item.title || "").trim();
    const durationSec = Number(item.duration) || 0;
    if (!title || durationSec <= 0 || !item.id) continue;
    const artObj = item.artwork || {};
    const artwork = normalizeHttps(
      artObj["480x480"] || artObj["1000x1000"] || artObj["150x150"] || ""
    );
    const user = item.user || {};
    tracks.push({
      id: `audius:${item.id}`,
      title,
      artist: (user.name || "Artis Audius").trim(),
      artist_id: user.id ? `audius:${user.id}` : null,
      album: "Single",
      album_id: null,
      artwork,
      audio_url: `/api/stream/audius/${encodeURIComponent(item.id)}`,
      duration_sec: Math.round(durationSec),
      stream_kind: "full",
      source: "audius",
      genre: item.genre || null,
      release_date: item.release_date || null,
      rank: i + 1,
    });
  }
  return tracks;
}

async function fetchAudiusTrending(genre, limit) {
  let lastErr = "tidak ada host Audius yang merespons";
  for (const host of AUDIUS_HOSTS) {
    try {
      const url = new URL(`${host}/v1/tracks/trending`);
      url.searchParams.set("app_name", APP_NAME);
      url.searchParams.set("time", "week");
      url.searchParams.set("limit", String(limit));
      if (genre && genre.trim()) {
        url.searchParams.set("genre", genre.trim());
      }
      const data = await fetchJson(url.toString(), 9000);
      const tracks = mapAudiusTracks(Array.isArray(data?.data) ? data.data : []);
      if (tracks.length > 0) return tracks;
    } catch (err) {
      lastErr = err.message || lastErr;
    }
  }
  throw new Error(lastErr);
}

async function searchAudiusTracks(query, limit) {
  const trimmed = (query || "").trim();
  if (!trimmed) return [];
  let lastErr = "pencarian Audius gagal";
  for (const host of AUDIUS_HOSTS) {
    try {
      const url = new URL(`${host}/v1/tracks/search`);
      url.searchParams.set("app_name", APP_NAME);
      url.searchParams.set("query", trimmed);
      url.searchParams.set("limit", String(limit));
      const data = await fetchJson(url.toString(), 9000);
      return mapAudiusTracks(Array.isArray(data?.data) ? data.data : []);
    } catch (err) {
      lastErr = err.message || lastErr;
    }
  }
  throw new Error(lastErr);
}

function extractItunesCollectionId(href) {
  try {
    const parsed = new URL(href);
    for (const seg of parsed.pathname.split("/").filter(Boolean)) {
      if (seg.startsWith("id") && /^id\d+$/.test(seg)) {
        return seg.slice(2);
      }
    }
  } catch {
    return null;
  }
  return null;
}

function extractRssAudio(entry) {
  const raw = entry?.link;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  for (const link of list) {
    const mime = link?.attributes?.type || "";
    if (mime.startsWith("audio/")) {
      const href = link?.attributes?.href;
      if (!href) continue;
      const millis = Number(link?.["im:duration"]?.label) || 30000;
      return { href, durationSec: Math.max(1, Math.floor(millis / 1000)) };
    }
  }
  return null;
}

async function fetchItunesTop(regionCode, limit) {
  const clamped = Math.max(5, Math.min(50, limit));
  const url = `https://itunes.apple.com/${regionCode}/rss/topsongs/limit=${clamped}/json`;
  const root = await fetchJson(url, 10000);
  const entries = Array.isArray(root?.feed?.entry) ? root.feed.entry : [];
  const tracks = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const title = (entry?.["im:name"]?.label || "").trim();
    const idRaw = entry?.id?.attributes?.["im:id"] || "";
    const audio = extractRssAudio(entry);
    if (!title || !idRaw || !audio) continue;

    const artist = (entry?.["im:artist"]?.label || "Artis").trim();
    const album = (entry?.["im:collection"]?.["im:name"]?.label || "Single").trim();
    const albumHref = entry?.["im:collection"]?.link?.attributes?.href || "";
    const cid = extractItunesCollectionId(albumHref);
    const images = Array.isArray(entry?.["im:image"]) ? entry["im:image"] : [];
    const lastImg = images[images.length - 1]?.label || "";
    const artwork = lastImg ? upgradeAppleArtwork(lastImg) : "";
    const genre = entry?.category?.attributes?.label || null;
    const rel = entry?.["im:releaseDate"]?.label;

    tracks.push({
      id: `apple:${idRaw}`,
      title,
      artist,
      artist_id: null,
      album,
      album_id: cid ? `apple:${cid}` : null,
      artwork,
      audio_url: proxyAudioPath(normalizeHttps(audio.href)),
      duration_sec: audio.durationSec,
      stream_kind: "preview",
      source: "apple",
      genre,
      release_date: rel ? String(rel).slice(0, 10) : null,
      rank: i + 1,
    });
  }
  return tracks;
}

async function searchItunes(query, limit) {
  const trimmed = (query || "").trim();
  if (!trimmed) return { tracks: [], albums: [] };
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", trimmed);
  url.searchParams.set("media", "music");
  url.searchParams.set("entity", "song");
  url.searchParams.set("limit", String(limit));
  const data = await fetchJson(url.toString(), 10000);

  const tracks = [];
  const albums = [];
  const seenAlbums = new Set();

  for (const item of Array.isArray(data?.results) ? data.results : []) {
    if (!item.previewUrl || !item.trackId) continue;
    const title = item.trackName || "Tanpa Judul";
    const artist = item.artistName || "Artis";
    const album = item.collectionName || "Single";
    const artwork = item.artworkUrl100 ? upgradeAppleArtwork(item.artworkUrl100) : "";
    const durationSec = Math.max(
      1,
      Math.floor((Number(item.trackTimeMillis) || 30000) / 1000)
    );
    const releaseDate = item.releaseDate ? String(item.releaseDate).slice(0, 10) : null;

    if (item.collectionId && !seenAlbums.has(item.collectionId) && albums.length < 8) {
      seenAlbums.add(item.collectionId);
      albums.push({
        id: String(item.collectionId),
        title: album,
        artist,
        artwork,
        source: "apple",
        release_date: releaseDate,
      });
    }

    tracks.push({
      id: `apple:${item.trackId}`,
      title,
      artist,
      artist_id: item.artistId ? `apple:${item.artistId}` : null,
      album,
      album_id: item.collectionId ? `apple:${item.collectionId}` : null,
      artwork,
      audio_url: proxyAudioPath(normalizeHttps(item.previewUrl)),
      duration_sec: durationSec,
      stream_kind: "preview",
      source: "apple",
      genre: item.primaryGenreName || null,
      release_date: releaseDate,
      rank: null,
    });
  }
  return { tracks, albums };
}

async function fetchItunesAlbum(collectionId) {
  if (!/^\d+$/.test(collectionId)) {
    const err = new Error("ID album Apple tidak valid");
    err.status = 400;
    throw err;
  }
  const url = `https://itunes.apple.com/lookup?id=${collectionId}&entity=song`;
  const data = await fetchJson(url, 10000);
  const items = Array.isArray(data?.results) ? data.results : [];
  if (items.length === 0) {
    const err = new Error("Data yang diminta tidak ditemukan");
    err.status = 404;
    throw err;
  }
  const header = items.find((i) => i.wrapperType === "collection") || items[0];
  const title = header.collectionName || "Album";
  const artist = header.artistName || "Artis";
  const artwork = header.artworkUrl100 ? upgradeAppleArtwork(header.artworkUrl100) : "";
  const releaseDate = header.releaseDate ? String(header.releaseDate).slice(0, 10) : null;
  const genre = header.primaryGenreName || null;

  const tracks = [];
  let rank = 1;
  for (const item of items) {
    if (item.wrapperType !== "track" || !item.previewUrl || !item.trackId) continue;
    const durationSec = Math.max(
      1,
      Math.floor((Number(item.trackTimeMillis) || 30000) / 1000)
    );
    tracks.push({
      id: `apple:${item.trackId}`,
      title: item.trackName || "Track",
      artist: item.artistName || artist,
      artist_id: item.artistId ? `apple:${item.artistId}` : null,
      album: title,
      album_id: `apple:${collectionId}`,
      artwork: item.artworkUrl100 ? upgradeAppleArtwork(item.artworkUrl100) : artwork,
      audio_url: proxyAudioPath(normalizeHttps(item.previewUrl)),
      duration_sec: durationSec,
      stream_kind: "preview",
      source: "apple",
      genre: item.primaryGenreName || genre,
      release_date: releaseDate,
      rank,
    });
    rank += 1;
  }

  return {
    id: collectionId,
    title,
    artist,
    artwork,
    source: "apple",
    release_date: releaseDate,
    genre,
    tracks,
  };
}

function bestDeezerImg(big, med) {
  return normalizeHttps(big || med || "");
}

function mapDeezerTrack(item, albumFallback = null, rank = null) {
  const preview = (item?.preview || "").trim();
  if (!preview || !item?.id) return null;
  const artistObj = item.artist || {};
  const albumObj = item.album || null;
  const albumTitle = albumObj?.title || albumFallback?.title || "Single";
  const albumId = albumObj?.id
    ? `deezer:${albumObj.id}`
    : albumFallback?.id
    ? `deezer:${albumFallback.id}`
    : null;
  const artwork = albumObj
    ? bestDeezerImg(albumObj.cover_big, albumObj.cover_medium)
    : albumFallback?.artwork || "";

  return {
    id: `deezer:${item.id}`,
    title: item.title || "Tanpa Judul",
    artist: artistObj.name || "Artis",
    artist_id: artistObj.id ? `deezer:${artistObj.id}` : null,
    album: albumTitle,
    album_id: albumId,
    artwork,
    audio_url: proxyAudioPath(normalizeHttps(preview)),
    duration_sec: Math.max(1, Number(item.duration) || 30),
    stream_kind: "preview",
    source: "deezer",
    genre: null,
    release_date: null,
    rank,
  };
}

async function fetchDeezerCharts(limit) {
  const data = await fetchJson(`https://api.deezer.com/chart/0?limit=${limit}`, 10000);
  const rawTracks = Array.isArray(data?.tracks?.data) ? data.tracks.data : [];
  const tracks = rawTracks
    .map((item, idx) => mapDeezerTrack(item, null, idx + 1))
    .filter(Boolean);

  const rawAlbums = Array.isArray(data?.albums?.data) ? data.albums.data : [];
  const albums = rawAlbums.map((a) => ({
    id: String(a.id),
    title: a.title || "Album",
    artist: a.artist?.name || "Artis",
    artwork: bestDeezerImg(a.cover_big, a.cover_medium),
    source: "deezer",
    release_date: null,
  }));

  return { tracks, albums };
}

async function searchDeezerArtists(query, limit = 8) {
  const trimmed = (query || "").trim();
  if (!trimmed) return [];
  const url = new URL("https://api.deezer.com/search/artist");
  url.searchParams.set("q", trimmed);
  url.searchParams.set("limit", String(limit));
  const data = await fetchJson(url.toString(), 8000);
  return (Array.isArray(data?.data) ? data.data : [])
    .filter((a) => a && a.id && a.name)
    .map((a) => ({
      id: String(a.id),
      name: a.name,
      image: bestDeezerImg(a.picture_big, a.picture_medium),
      fans: Number(a.nb_fan) || 0,
      source: "deezer",
    }));
}

async function searchDeezer(query, limit) {
  const trimmed = (query || "").trim();
  if (!trimmed) return { tracks: [], albums: [], artists: [] };
  const url = new URL("https://api.deezer.com/search");
  url.searchParams.set("q", trimmed);
  url.searchParams.set("limit", String(limit));
  const [data, directArtists] = await Promise.all([
    fetchJson(url.toString(), 10000),
    searchDeezerArtists(trimmed, 8).catch(() => []),
  ]);

  const tracks = [];
  const albums = [];
  const artists = [...directArtists];
  const seenAlbums = new Set();
  const seenArtists = new Set(artists.map((a) => String(a.id)));

  for (const item of Array.isArray(data?.data) ? data.data : []) {
    if (item.artist?.id && !seenArtists.has(String(item.artist.id)) && artists.length < 10) {
      seenArtists.add(String(item.artist.id));
      artists.push({
        id: String(item.artist.id),
        name: item.artist.name || "Artis",
        image: bestDeezerImg(item.artist.picture_big, item.artist.picture_medium),
        fans: 0,
        source: "deezer",
      });
    }
    if (item.album?.id && !seenAlbums.has(item.album.id) && albums.length < 8) {
      seenAlbums.add(item.album.id);
      albums.push({
        id: String(item.album.id),
        title: item.album.title || "Album",
        artist: item.artist?.name || "Artis",
        artwork: bestDeezerImg(item.album.cover_big, item.album.cover_medium),
        source: "deezer",
        release_date: null,
      });
    }
    const mapped = mapDeezerTrack(item, null, null);
    if (mapped) tracks.push(mapped);
  }

  return { tracks, albums, artists };
}

async function fetchDeezerAlbum(albumId) {
  if (!/^\d+$/.test(albumId)) {
    const err = new Error("ID album Deezer tidak valid");
    err.status = 400;
    throw err;
  }
  const data = await fetchJson(`https://api.deezer.com/album/${albumId}`, 10000);
  if (!data?.id) {
    const err = new Error("Data yang diminta tidak ditemukan");
    err.status = 404;
    throw err;
  }
  const artwork = bestDeezerImg(data.cover_big, data.cover_medium);
  const title = data.title || "Album";
  const artist = data.artist?.name || "Artis";
  const fallback = { id: albumId, title, artwork };
  const rawTracks = Array.isArray(data.tracks?.data) ? data.tracks.data : [];
  const tracks = rawTracks
    .map((item, idx) => mapDeezerTrack(item, fallback, idx + 1))
    .filter(Boolean);

  return {
    id: albumId,
    title,
    artist,
    artwork,
    source: "deezer",
    release_date: data.release_date || null,
    genre: null,
    tracks,
  };
}

async function fetchDeezerArtist(artistId) {
  if (!/^\d+$/.test(artistId)) {
    const err = new Error("ID artis Deezer tidak valid");
    err.status = 400;
    throw err;
  }
  const [infoRes, topRes] = await Promise.allSettled([
    fetchJson(`https://api.deezer.com/artist/${artistId}`, 10000),
    fetchJson(`https://api.deezer.com/artist/${artistId}/top?limit=25`, 10000),
  ]);
  if (infoRes.status !== "fulfilled" || !infoRes.value?.id) {
    const err = new Error("Data yang diminta tidak ditemukan");
    err.status = 404;
    throw err;
  }
  const artist = infoRes.value;
  const rawTracks =
    topRes.status === "fulfilled" && Array.isArray(topRes.value?.data)
      ? topRes.value.data
      : [];
  const tracks = rawTracks
    .map((item, idx) => mapDeezerTrack(item, null, idx + 1))
    .filter(Boolean);

  return {
    id: String(artist.id),
    name: artist.name || "Artis",
    image: bestDeezerImg(artist.picture_big, artist.picture_medium),
    fans: typeof artist.nb_fan === "number" ? artist.nb_fan : null,
    tracks,
  };
}

function cleanTrackTitle(title) {
  const trimmed = (title || "").trim();
  for (const marker of [
    " (feat.",
    " (Feat.",
    " [feat.",
    " - Remastered",
    " (Remastered",
  ]) {
    const idx = trimmed.indexOf(marker);
    if (idx >= 0) return trimmed.slice(0, idx).trim();
  }
  return trimmed;
}

function parseLrc(raw) {
  const lines = [];
  for (const line of String(raw || "").split(/\r?\n/)) {
    const match = line.trim().match(/^\[(\d+):(\d+)(?:\.(\d+))?\](.*)$/);
    if (!match) continue;
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const fracStr = (match[3] || "0").slice(0, 3);
    const fracMs =
      fracStr.length === 1
        ? Number(fracStr) * 100
        : fracStr.length === 2
        ? Number(fracStr) * 10
        : Number(fracStr);
    const text = (match[4] || "").trim();
    if (!text) continue;
    lines.push({ time_ms: mins * 60000 + secs * 1000 + fracMs, text });
  }
  lines.sort((a, b) => a.time_ms - b.time_ms);
  return lines;
}

function recordToLyricsPayload(record) {
  const synced = record?.syncedLyrics ? parseLrc(record.syncedLyrics) : [];
  const plain = record?.plainLyrics?.trim() ? record.plainLyrics : null;
  const found = synced.length > 0 || Boolean(plain);
  return { found, synced, plain, source: found ? "LRCLIB" : null };
}

async function fetchLyrics(artist, title, durationSec) {
  const cleanTitle = cleanTrackTitle(title);
  const cleanArtist = (artist || "").trim();
  if (!cleanTitle) return { found: false, synced: [], plain: null, source: null };

  try {
    const getUrl = new URL("https://lrclib.net/api/get");
    getUrl.searchParams.set("track_name", cleanTitle);
    if (cleanArtist) getUrl.searchParams.set("artist_name", cleanArtist);
    if (Number.isFinite(durationSec) && durationSec > 35) {
      getUrl.searchParams.set("duration", String(Math.round(durationSec)));
    }
    const direct = await fetchJson(getUrl.toString(), 8000);
    const payload = recordToLyricsPayload(direct);
    if (payload.found) return payload;
  } catch {
    // Fall through to LRCLIB search endpoint.
  }

  try {
    const searchUrl = new URL("https://lrclib.net/api/search");
    searchUrl.searchParams.set(
      "q",
      cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle
    );
    const records = await fetchJson(searchUrl.toString(), 8000);
    if (!Array.isArray(records) || records.length === 0) {
      return { found: false, synced: [], plain: null, source: null };
    }
    const best =
      records.find((r) => r?.syncedLyrics && r.syncedLyrics.trim()) ||
      records.find((r) => r?.plainLyrics && r.plainLyrics.trim());
    return best
      ? recordToLyricsPayload(best)
      : { found: false, synced: [], plain: null, source: null };
  } catch {
    return { found: false, synced: [], plain: null, source: null };
  }
}

function mergeAndDedupeTracks(youtubeTracks, fullTracks, deezerTracks, itunesTracks) {
  const seen = new Set();
  const out = [];
  for (const track of [...youtubeTracks, ...fullTracks, ...deezerTracks, ...itunesTracks]) {
    const key = `${track.title.trim().toLowerCase()}::${track.artist.trim().toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(track);
    }
  }
  const rankKey = (t) => {
    if (t.stream_kind === "full" && t.source === "youtube") return 0;
    if (t.stream_kind === "full") return 1;
    if (t.source === "deezer") return 2;
    return 3;
  };
  out.sort((a, b) => rankKey(a) - rankKey(b));
  return out;
}

function mergeAlbums(primary, secondary) {
  const seen = new Set();
  const out = [];
  for (const album of [...primary, ...secondary]) {
    const key = `${album.title.trim().toLowerCase()}::${album.artist.trim().toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(album);
      if (out.length >= 10) break;
    }
  }
  return out;
}

function normalizeMatchTokens(str) {
  return (str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

async function resolveFullViaAudius(artist, title) {
  const cleanTitle = cleanTrackTitle(title);
  const query = `${artist} ${cleanTitle}`.trim();
  const candidates = await searchAudiusTracks(query, 8);
  const titleTokens = normalizeMatchTokens(cleanTitle);
  const artistTokens = normalizeMatchTokens(artist);
  if (titleTokens.length === 0) return null;

  for (const cand of candidates) {
    const candTitle = cand.title.toLowerCase();
    const candArtist = cand.artist.toLowerCase();
    const titleHits = titleTokens.filter((tok) => candTitle.includes(tok)).length;
    const artistHits =
      artistTokens.length === 0
        ? 1
        : artistTokens.filter((tok) => candArtist.includes(tok) || candTitle.includes(tok))
            .length;
    if (titleHits / titleTokens.length >= 0.75 && artistHits >= 1) {
      const rawId = cand.id.replace(/^audius:/, "");
      return {
        resolved: true,
        audio_url: `/api/stream/audius/${encodeURIComponent(rawId)}`,
        duration_sec: cand.duration_sec,
        video_id: cand.id,
        matched_title: cand.title,
      };
    }
  }
  return null;
}

function curateRecommendationPool(candidates, excludeSet, seed) {
  const seen = new Set();
  const artistCounts = new Map();
  const fresh = [];
  const fallback = [];

  for (const track of candidates) {
    if (!track || !track.id || !track.title) continue;
    const dedupeKey = `${track.title.trim().toLowerCase()}::${(track.artist || "").trim().toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    if (excludeSet.has(track.id)) {
      fallback.push(track);
      continue;
    }
    fresh.push(track);
  }

  fresh.sort((a, b) => Number(Boolean(b.artwork)) - Number(Boolean(a.artwork)));

  const diverse = [];
  const overflow = [];
  for (const track of fresh) {
    const aKey = (track.artist || "").trim().toLowerCase();
    const count = artistCounts.get(aKey) || 0;
    if (count < 2) {
      artistCounts.set(aKey, count + 1);
      diverse.push(track);
    } else {
      overflow.push(track);
    }
  }

  const ordered = [...diverse, ...overflow, ...fallback];
  if (ordered.length > 4 && seed > 0) {
    const shift = (seed * 4) % ordered.length;
    return [...ordered.slice(shift), ...ordered.slice(0, shift)].slice(0, 12);
  }
  return ordered.slice(0, 12);
}

const YOUTUBE_FIRST_VIBES = new Set(["dj", "koplo", "phonk", "acoustic"]);

async function buildRecommendations({ artists, vibe, vibeQuery, excludeIds, seed }) {
  const excludeSet = new Set(excludeIds);
  const hasPersonal = artists.length > 0 || Boolean(vibeQuery) || Boolean(vibe);

  if (!hasPersonal) {
    const [idRes, glRes, dzRes] = await Promise.allSettled([
      fetchItunesTop("id", 12),
      fetchItunesTop("us", 10),
      fetchDeezerCharts(10),
    ]);
    const idList = idRes.status === "fulfilled" ? idRes.value.slice(1) : [];
    const glList = glRes.status === "fulfilled" ? glRes.value : [];
    const dzList = dzRes.status === "fulfilled" ? dzRes.value.tracks : [];
    const interleaved = [];
    const maxLen = Math.max(idList.length, glList.length, dzList.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (idList[i]) interleaved.push(idList[i]);
      if (glList[i]) interleaved.push(glList[i]);
      if (dzList[i]) interleaved.push(dzList[i]);
    }
    return {
      personalized: false,
      tracks: curateRecommendationPool(interleaved, excludeSet, seed),
    };
  }

  const ytPreferred = YOUTUBE_FIRST_VIBES.has(vibe);
  const queries = [];

  if (artists[0]) {
    if (ytPreferred) {
      queries.push(searchYoutubeTracks(artists[0], 10));
    } else {
      queries.push(searchDeezer(artists[0], 10).then((r) => r.tracks));
      queries.push(searchItunes(artists[0], 10).then((r) => r.tracks));
    }
  }

  if (artists[1]) {
    if (ytPreferred) {
      queries.push(searchYoutubeTracks(artists[1], 8));
    } else {
      queries.push(searchDeezer(artists[1], 8).then((r) => r.tracks));
      queries.push(searchItunes(artists[1], 8).then((r) => r.tracks));
    }
  }

  const discoveryQuery = vibeQuery || (vibe ? `${vibe} music hits` : "");
  if (discoveryQuery) {
    if (ytPreferred) {
      queries.push(searchYoutubeTracks(discoveryQuery, 12));
      queries.push(searchAudiusTracks(discoveryQuery, 6));
    } else {
      queries.push(searchDeezer(discoveryQuery, 10).then((r) => r.tracks));
      queries.push(searchItunes(discoveryQuery, 10).then((r) => r.tracks));
      queries.push(searchAudiusTracks(discoveryQuery, 6));
    }
  }

  const settled = await Promise.allSettled(queries);
  const lists = settled
    .filter((r) => r.status === "fulfilled" && Array.isArray(r.value))
    .map((r) => r.value);

  const totalCount = lists.reduce((acc, l) => acc + l.length, 0);
  if (totalCount < 6 && artists[0]) {
    const ytFallback = await searchYoutubeTracks(artists[0], 10).catch(() => []);
    if (ytFallback.length > 0) lists.push(ytFallback);
  }

  const interleaved = [];
  const maxLen = lists.reduce((m, l) => Math.max(m, l.length), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const list of lists) {
      if (list[i]) interleaved.push(list[i]);
    }
  }

  return {
    personalized: true,
    tracks: curateRecommendationPool(interleaved, excludeSet, seed),
  };
}

const TRACK_INTENT_KEYWORDS =
  /\b(dj|remix|rmx|koplo|jedag|jedug|full\s*bass|slow\s*bass|slowed|reverb|sped\s*up|cover|acoustic|akustik|lirik|lyrics|karaoke|instrumental|ost|soundtrack|mashup|tiktok|viral|fyp|mix|nonstop|lagu|musik|song|music|hits|terbaru|galau|santai|chill|lofi|lo-fi|phonk|club|house)\b/i;

function normSearchStr(raw) {
  return String(raw || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanTitleForSearch(raw) {
  return normSearchStr(
    String(raw || "")
      .replace(/[\[(][^\]()]{1,48}[\])]/g, " ")
      .replace(/\b(official|video|audio|lyric|lyrics|mv|hd|4k|remastered|feat\.?|ft\.?)\b/gi, " ")
  );
}

function scoreArtistMatch(queryNorm, qTokens, artist) {
  const nameNorm = normSearchStr(artist?.name);
  if (!nameNorm || !queryNorm) return 0;
  let score = 0;
  if (nameNorm === queryNorm) {
    score = 100;
  } else if (nameNorm.startsWith(queryNorm) && queryNorm.length >= 3) {
    score = 72 + Math.round((queryNorm.length / Math.max(queryNorm.length, nameNorm.length)) * 22);
  } else if (queryNorm.startsWith(nameNorm) && nameNorm.length >= 4 && qTokens.length <= 2) {
    score = 68;
  } else {
    const aTokens = nameNorm.split(" ").filter(Boolean);
    const matched = qTokens.filter((t) => aTokens.includes(t)).length;
    if (matched > 0) {
      const ratioQ = matched / qTokens.length;
      const ratioA = matched / aTokens.length;
      score = Math.round((ratioQ * 0.65 + ratioA * 0.35) * 82);
    }
  }
  const fansBonus = artist?.fans > 0 ? Math.min(8, Math.floor(Math.log10(artist.fans + 10) * 1.4)) : 0;
  return score > 0 ? score + fansBonus : 0;
}

function scoreTrackTitleMatch(queryNorm, qTokens, track) {
  const cleanTitle = cleanTitleForSearch(track?.title);
  const fullTitle = normSearchStr(track?.title);
  const artistNorm = normSearchStr(track?.artist);
  if (!queryNorm) return 0;

  let score = 0;
  if (cleanTitle === queryNorm || fullTitle === queryNorm) {
    score = 98;
  } else if (
    (cleanTitle.startsWith(queryNorm) || fullTitle.startsWith(queryNorm)) &&
    queryNorm.length >= 4
  ) {
    score = 78;
  } else if (fullTitle.includes(queryNorm) && queryNorm.length >= 4) {
    score = 66;
  } else if (qTokens.length >= 2) {
    const combined = `${artistNorm} ${fullTitle}`;
    const matchedAll = qTokens.filter((t) => combined.includes(t)).length;
    const matchedTitle = qTokens.filter((t) => fullTitle.includes(t)).length;
    if (matchedTitle > 0) {
      score = Math.round((matchedTitle / qTokens.length) * 62 + (matchedAll / qTokens.length) * 18);
    }
  }
  return score;
}

function analyzeAndRankSearch(rawQuery, rawArtists, rawTracks) {
  const queryNorm = normSearchStr(rawQuery);
  const qTokens = queryNorm.split(" ").filter(Boolean);
  const hasDashPair = /\s[-–]\s/.test(rawQuery);
  const hasTrackKeyword = TRACK_INTENT_KEYWORDS.test(rawQuery);

  const rankedArtists = (Array.isArray(rawArtists) ? rawArtists : [])
    .map((artist) => ({
      artist,
      score: scoreArtistMatch(queryNorm, qTokens, artist),
    }))
    .sort((a, b) => b.score - a.score || (b.artist.fans || 0) - (a.artist.fans || 0));

  const topArtistEntry = rankedArtists[0] || null;
  const topArtistScore = topArtistEntry ? topArtistEntry.score : 0;
  const isExactArtist = topArtistEntry && normSearchStr(topArtistEntry.artist.name) === queryNorm;

  const tracksArr = Array.isArray(rawTracks) ? rawTracks : [];
  let topTitleScore = 0;
  let exactTitleCount = 0;
  let exactTitleByOtherArtist = 0;
  let artistDominantTracks = 0;
  const topArtistNameNorm = topArtistEntry ? normSearchStr(topArtistEntry.artist.name) : "";
  const topArtistFans = topArtistEntry ? Number(topArtistEntry.artist.fans) || 0 : 0;
  const inspectCount = Math.min(tracksArr.length, 14);
  for (let i = 0; i < inspectCount; i += 1) {
    const t = tracksArr[i];
    const tScore = scoreTrackTitleMatch(queryNorm, qTokens, t);
    if (tScore > topTitleScore) topTitleScore = tScore;
    if (tScore >= 92) exactTitleCount += 1;
    const aNorm = normSearchStr(t.artist);
    const isByTopArtist =
      aNorm === queryNorm ||
      (topArtistNameNorm && aNorm === topArtistNameNorm && topArtistScore >= 72) ||
      (qTokens.length >= 1 && qTokens.every((tok) => aNorm.includes(tok)) && aNorm.length <= queryNorm.length + 12);
    if (isByTopArtist) {
      artistDominantTracks += 1;
    } else if (tScore >= 76) {
      exactTitleByOtherArtist += 1;
    }
  }

  // Disambiguate hit songs that share a name with a small artist (e.g. "Komang" by Raim Laode vs small artist "Komang").
  const songTitleDominates =
    exactTitleByOtherArtist >= 2 &&
    artistDominantTracks <= 1 &&
    topArtistFans < 150000;

  let artistIntentScore =
    topArtistScore +
    (artistDominantTracks >= 3 ? 28 : artistDominantTracks * 6) +
    (topArtistFans >= 50000 ? 12 : topArtistFans < 3000 ? -18 : 0) -
    (songTitleDominates ? 42 : 0);

  let trackIntentScore =
    topTitleScore +
    (hasDashPair ? 75 : 0) +
    (hasTrackKeyword && !isExactArtist ? 70 : 0) +
    (qTokens.length >= 4 && !isExactArtist ? 24 : 0) +
    (exactTitleCount > 0 && !isExactArtist ? 18 : 0) +
    (songTitleDominates ? 55 : 0);

  let intent = "track";
  if (
    rankedArtists.length > 0 &&
    topArtistScore >= 72 &&
    !hasDashPair &&
    (!hasTrackKeyword || isExactArtist) &&
    !songTitleDominates &&
    artistIntentScore >= trackIntentScore
  ) {
    intent = "artist";
  }

  const orderedArtists = rankedArtists.map((x) => x.artist).slice(0, 8);
  const topArtistNorm = orderedArtists[0] ? normSearchStr(orderedArtists[0].name) : "";

  const orderedTracks = tracksArr
    .map((track, idx) => {
      const tNorm = normSearchStr(track.artist);
      const titleScore = scoreTrackTitleMatch(queryNorm, qTokens, track);
      const artistMatch =
        tNorm === queryNorm || (topArtistNorm && tNorm === topArtistNorm)
          ? 36
          : tNorm.includes(queryNorm)
            ? 18
            : 0;
      const total =
        intent === "artist"
          ? artistMatch * 2 + titleScore * 0.45 - idx * 0.6
          : titleScore * 1.65 + (songTitleDominates ? 0 : artistMatch * 0.4) - idx * 0.6;
      return { track, total };
    })
    .sort((a, b) => b.total - a.total)
    .map((x) => x.track);

  return {
    intent,
    top_artist: intent === "artist" && orderedArtists[0] ? orderedArtists[0] : null,
    artists: orderedArtists,
    tracks: orderedTracks,
  };
}

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Range, Authorization");
}

function sendJson(res, status, data, cacheControl = null) {
  res.statusCode = status;
  setCorsHeaders(res);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (cacheControl) {
    res.setHeader("Cache-Control", cacheControl);
  }
  res.end(JSON.stringify(data));
}

function extractApiSubpath(req, parsedUrl) {
  const fromRewrite = parsedUrl.searchParams.get("__path");
  if (fromRewrite !== null) {
    return fromRewrite.replace(/^\/+/, "");
  }
  const pathname = parsedUrl.pathname.replace(/^\/api\/?/, "");
  return pathname.replace(/^\/+/, "");
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    setCorsHeaders(res);
    res.end();
    return;
  }
  const host = req.headers.host || "localhost";
  const parsedUrl = new URL(req.url || "/", `https://${host}`);
  const subpath = extractApiSubpath(req, parsedUrl);
  const segments = subpath.split("/").filter(Boolean);

  try {
    if (subpath === "health" || subpath === "") {
      return sendJson(res, 200, {
        status: "ok",
        service: "ocify-music",
        version: "1.7.0",
        runtime: "vercel-serverless",
        db_connected: isDatabaseConfigured(),
      });
    }

    if (await handleCloudRoute(subpath, req, res, parsedUrl, sendJson)) {
      return;
    }

    if (subpath === "recommendations") {
      const artists = (parsedUrl.searchParams.get("artists") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3);
      const vibe = (parsedUrl.searchParams.get("vibe") || "").trim().toLowerCase();
      const vibeQuery = (parsedUrl.searchParams.get("vibe_query") || "").trim();
      const excludeIds = (parsedUrl.searchParams.get("exclude") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const seed = Math.max(0, Number.parseInt(parsedUrl.searchParams.get("seed") || "0", 10) || 0);

      const payload = await buildRecommendations({
        artists,
        vibe,
        vibeQuery,
        excludeIds,
        seed,
      });
      return sendJson(res, 200, payload, "public, s-maxage=90, stale-while-revalidate=180");
    }

    if (subpath === "home") {
      const [au, id, gl, dz] = await Promise.allSettled([
        fetchAudiusTrending(null, 12),
        fetchItunesTop("id", 15),
        fetchItunesTop("us", 15),
        fetchDeezerCharts(12),
      ]);
      const fullTrending = au.status === "fulfilled" ? au.value : [];
      const chartIndonesia = id.status === "fulfilled" ? id.value : [];
      const chartGlobal = gl.status === "fulfilled" ? gl.value : [];
      const albums = dz.status === "fulfilled" ? dz.value.albums : [];

      if (
        fullTrending.length === 0 &&
        chartIndonesia.length === 0 &&
        chartGlobal.length === 0
      ) {
        return sendJson(res, 502, {
          error: "semua layanan musik sedang tidak dapat dijangkau",
        });
      }

      return sendJson(
        res,
        200,
        {
          featured: chartIndonesia[0] || chartGlobal[0] || fullTrending[0] || null,
          full_trending: fullTrending,
          dj_viral: [],
          chart_indonesia: chartIndonesia,
          chart_global: chartGlobal,
          albums,
          runtime: "vercel-serverless",
          updated_at: String(Math.floor(Date.now() / 1000)),
        },
        "public, s-maxage=300, stale-while-revalidate=600"
      );
    }

    if (subpath === "charts") {
      const region = (parsedUrl.searchParams.get("region") || "id").trim().toLowerCase();
      const genre = (parsedUrl.searchParams.get("genre") || "").trim();

      if (region === "id") {
        const tracks = await fetchItunesTop("id", 25);
        return sendJson(
          res,
          200,
          {
            region: "id",
            label: "Top Indonesia",
            source_note:
              "Chart Apple Music Indonesia (pencocokan lagu penuh otomatis dengan cadangan pratinjau 30 dtk)",
            tracks,
          },
          "public, s-maxage=300, stale-while-revalidate=600"
        );
      }
      if (region === "global") {
        const tracks = await fetchItunesTop("us", 25);
        return sendJson(
          res,
          200,
          {
            region: "global",
            label: "Top Global",
            source_note:
              "Chart Apple Music Global (pencocokan lagu penuh otomatis dengan cadangan pratinjau 30 dtk)",
            tracks,
          },
          "public, s-maxage=300, stale-while-revalidate=600"
        );
      }
      if (region === "deezer") {
        const bundle = await fetchDeezerCharts(25);
        return sendJson(
          res,
          200,
          {
            region: "deezer",
            label: "Global Deezer",
            source_note:
              "Chart Global Deezer (pencocokan lagu penuh otomatis dengan cadangan pratinjau 30 dtk)",
            tracks: bundle.tracks,
          },
          "public, s-maxage=300, stale-while-revalidate=600"
        );
      }
      if (region === "youtube") {
        const { category, tracks } = await fetchYoutubeCategory(genre || "dj-viral", 24);
        return sendJson(
          res,
          200,
          {
            region: "youtube",
            label: `YouTube & DJ: ${category.label}`,
            source_note:
              "Katalog lengkap YouTube: DJ Viral, Remix, Koplo, Phonk, Cover, hingga Pop terbaru (diputar penuh)",
            tracks,
          },
          "public, s-maxage=300, stale-while-revalidate=600"
        );
      }
      if (region === "audius") {
        const tracks = await fetchAudiusTrending(genre || null, 25);
        return sendJson(
          res,
          200,
          {
            region: "audius",
            label: genre ? `Lagu Penuh Trending: ${genre}` : "Lagu Penuh Trending",
            source_note: "Streaming lagu penuh gratis dari katalog terbuka Audius",
            tracks,
          },
          "public, s-maxage=300, stale-while-revalidate=600"
        );
      }
      return sendJson(res, 400, {
        error: "region harus salah satu dari: id, global, deezer, youtube, audius",
      });
    }

    if (subpath === "search") {
      const query = (parsedUrl.searchParams.get("q") || "").trim();
      if (!query) {
        return sendJson(res, 400, { error: "kata kunci pencarian wajib diisi" });
      }
      const scope = (parsedUrl.searchParams.get("scope") || "all").trim().toLowerCase();

      let ytTracks = [];
      let auTracks = [];
      let dz = { tracks: [], albums: [], artists: [] };
      let it = { tracks: [], albums: [] };

      if (scope === "youtube") {
        const [ytRes, dzArtRes] = await Promise.allSettled([
          searchYoutubeTracks(query, 25),
          searchDeezerArtists(query, 6),
        ]);
        if (ytRes.status === "fulfilled") ytTracks = ytRes.value;
        if (dzArtRes.status === "fulfilled") dz.artists = dzArtRes.value;
      } else if (scope === "full") {
        const [ytRes, auRes, dzArtRes] = await Promise.allSettled([
          searchYoutubeTracks(query, 18),
          searchAudiusTracks(query, 16),
          searchDeezerArtists(query, 6),
        ]);
        if (ytRes.status === "fulfilled") ytTracks = ytRes.value;
        if (auRes.status === "fulfilled") auTracks = auRes.value;
        if (dzArtRes.status === "fulfilled") dz.artists = dzArtRes.value;
      } else if (scope === "mainstream") {
        const [dzRes, itRes] = await Promise.allSettled([
          searchDeezer(query, 18),
          searchItunes(query, 18),
        ]);
        if (dzRes.status === "fulfilled") dz = dzRes.value;
        if (itRes.status === "fulfilled") it = itRes.value;
      } else {
        const [ytRes, auRes, dzRes, itRes] = await Promise.allSettled([
          searchYoutubeTracks(query, 18),
          searchAudiusTracks(query, 10),
          searchDeezer(query, 12),
          searchItunes(query, 12),
        ]);
        if (ytRes.status === "fulfilled") ytTracks = ytRes.value;
        if (auRes.status === "fulfilled") auTracks = auRes.value;
        if (dzRes.status === "fulfilled") dz = dzRes.value;
        if (itRes.status === "fulfilled") it = itRes.value;
      }

      const mergedTracks = mergeAndDedupeTracks(ytTracks, auTracks, dz.tracks, it.tracks);
      const ranked = analyzeAndRankSearch(query, dz.artists, mergedTracks);

      return sendJson(
        res,
        200,
        {
          query,
          scope,
          intent: ranked.intent,
          top_artist: ranked.top_artist,
          tracks: ranked.tracks,
          albums: mergeAlbums(dz.albums, it.albums),
          artists: ranked.artists,
        },
        "public, s-maxage=120, stale-while-revalidate=300"
      );
    }

    if (segments[0] === "album" && segments[1] && segments[2]) {
      const source = decodeURIComponent(segments[1]).toLowerCase();
      const id = decodeURIComponent(segments[2]);
      let detail;
      if (source === "deezer") {
        detail = await fetchDeezerAlbum(id);
      } else if (source === "apple" || source === "itunes") {
        detail = await fetchItunesAlbum(id);
      } else {
        return sendJson(res, 400, { error: "sumber album tidak dikenali" });
      }
      return sendJson(res, 200, detail, "public, s-maxage=600, stale-while-revalidate=1200");
    }

    if (segments[0] === "artist" && segments[1]) {
      const rawId = decodeURIComponent(segments[1]);
      const cleanId = rawId.startsWith("deezer:") ? rawId.slice(7) : rawId;
      const detail = await fetchDeezerArtist(cleanId);
      return sendJson(res, 200, detail, "public, s-maxage=600, stale-while-revalidate=1200");
    }

    if (subpath === "lyrics") {
      const title = (parsedUrl.searchParams.get("title") || "").trim();
      const artist = (parsedUrl.searchParams.get("artist") || "").trim();
      if (!title) {
        return sendJson(res, 400, { error: "judul lagu wajib diisi" });
      }
      const durParam = parsedUrl.searchParams.get("duration");
      const dur = durParam ? Number(durParam) : NaN;
      const payload = await fetchLyrics(artist, title, dur);
      return sendJson(res, 200, payload, "public, s-maxage=1800, stale-while-revalidate=3600");
    }

    if (subpath === "resolve/full") {
      const explicitVid = (parsedUrl.searchParams.get("video_id") || "").trim();
      const title = (parsedUrl.searchParams.get("title") || "").trim();
      const artist = (parsedUrl.searchParams.get("artist") || "").trim();
      const isNativeReq = parsedUrl.searchParams.get("native") === "1";

      if (explicitVid) {
        if (!isValidVideoId(explicitVid)) {
          return sendJson(res, 400, { error: "ID video YouTube tidak valid" });
        }
        const direct = isNativeReq ? null : await resolveYoutubeDirectAudio(explicitVid, true);
        if (direct) {
          return sendJson(
            res,
            200,
            {
              resolved: true,
              mode: "direct",
              audio_url: `/api/stream/yt/${encodeURIComponent(explicitVid)}`,
              duration_sec: direct.durationSec || 0,
              video_id: explicitVid,
              matched_title: title || direct.title || explicitVid,
            },
            "public, s-maxage=300"
          );
        }
        return sendJson(
          res,
          200,
          {
            resolved: true,
            mode: "embed",
            audio_url: "",
            duration_sec: 0,
            video_id: explicitVid,
            matched_title: title || explicitVid,
          },
          "public, s-maxage=300"
        );
      }

      if (!title) {
        return sendJson(res, 400, { error: "judul lagu wajib diisi" });
      }

      // Prioritize YouTube official audio first (~350ms + fast native iOS AAC-LC streaming).
      const ytQuery = `${artist} ${cleanTrackTitle(title)} official audio`.trim();
      const ytList = await searchYoutubeTracks(ytQuery, 3).catch(() => []);
      if (ytList.length > 0) {
        const first = ytList[0];
        const vid = first.id.replace(/^yt:/, "");
        const direct = isNativeReq ? null : await resolveYoutubeDirectAudio(vid, true);
        if (direct) {
          return sendJson(
            res,
            200,
            {
              resolved: true,
              mode: "direct",
              audio_url: `/api/stream/yt/${encodeURIComponent(vid)}`,
              duration_sec: direct.durationSec || first.duration_sec,
              video_id: vid,
              matched_title: first.title,
            },
            "public, s-maxage=300"
          );
        }
        return sendJson(
          res,
          200,
          {
            resolved: true,
            mode: "embed",
            audio_url: "",
            duration_sec: first.duration_sec,
            video_id: vid,
            matched_title: first.title,
          },
          "public, s-maxage=300"
        );
      }

      // Fallback to Audius only when YouTube has no match, and never return an "audius:" value in video_id.
      const matched = await resolveFullViaAudius(artist, title).catch(() => null);
      if (matched) {
        return sendJson(
          res,
          200,
          {
            ...matched,
            video_id: "",
            source: "audius",
          },
          "public, s-maxage=1800"
        );
      }

      return sendJson(res, 404, {
        error: "Audio penuh tidak ditemukan, beralih ke pratinjau.",
      });
    }

    if (segments[0] === "stream" && segments[1] === "yt" && segments[2]) {
      const videoId = decodeURIComponent(segments[2]);
      if (!isValidVideoId(videoId)) {
        return sendJson(res, 400, { error: "ID video YouTube tidak valid" });
      }
      const direct = await resolveYoutubeDirectAudio(videoId);
      if (!direct || !direct.url) {
        return sendJson(res, 502, { error: "Stream audio langsung tidak tersedia" });
      }

      const rangeHeader = String(req.headers.range || "");
      let start = 0;
      let reqEnd = -1;
      const m = /^bytes=(\d+)-(\d*)$/i.exec(rangeHeader.trim());
      if (m) {
        start = Math.max(0, Number(m[1]) || 0);
        if (m[2]) reqEnd = Number(m[2]);
      }
      const maxEnd = start + YT_CHUNK_BYTES - 1;
      let end = reqEnd >= start ? Math.min(reqEnd, maxEnd) : maxEnd;
      if (direct.contentLength > 0) {
        end = Math.min(end, direct.contentLength - 1);
      }
      if (direct.contentLength > 0 && start >= direct.contentLength) {
        res.statusCode = 416;
        setCorsHeaders(res);
        res.setHeader("Content-Range", `bytes */${direct.contentLength}`);
        res.end();
        return;
      }

      const upstream = await fetch(direct.url, {
        headers: {
          "User-Agent": direct.userAgent || YT_IOS_UA,
          Range: `bytes=${start}-${end}`,
        },
      });
      if (!upstream.ok && upstream.status !== 206) {
        YT_STREAM_CACHE.delete(videoId);
        return sendJson(res, 502, { error: `stream yt HTTP ${upstream.status}` });
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      const upstreamRange = upstream.headers.get("content-range");
      const totalSize =
        direct.contentLength ||
        (upstreamRange && Number(upstreamRange.split("/")[1])) ||
        start + buf.byteLength;

      res.statusCode = 206;
      setCorsHeaders(res);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "public, max-age=300");
      res.setHeader(
        "Content-Type",
        upstream.headers.get("content-type") || direct.mimeType || "audio/mp4"
      );
      res.setHeader(
        "Content-Range",
        upstreamRange || `bytes ${start}-${start + buf.byteLength - 1}/${totalSize}`
      );
      res.setHeader("Content-Length", String(buf.byteLength));
      res.end(buf);
      return;
    }

    if (segments[0] === "stream" && segments[1] === "audius" && segments[2]) {
      const trackId = decodeURIComponent(segments[2]);
      if (!isValidAudiusId(trackId)) {
        return sendJson(res, 400, { error: "ID lagu Audius tidak valid" });
      }
      // Redirect immediately to Audius CDN without a slow blocking HEAD roundtrip.
      res.statusCode = 302;
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Cache-Control", "public, max-age=300");
      res.setHeader(
        "Location",
        `${AUDIUS_HOSTS[0]}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`
      );
      res.end();
      return;
    }

    if (subpath === "proxy/audio") {
      const rawUrl = parsedUrl.searchParams.get("url") || "";
      const allowed = isAllowedAudioUrl(rawUrl);
      if (!allowed) {
        return sendJson(res, 403, { error: "Host audio tidak diizinkan" });
      }
      const forwardHeaders = { "User-Agent": USER_AGENT };
      if (req.headers.range) {
        forwardHeaders.Range = req.headers.range;
      }
      const upstream = await fetch(allowed.toString(), { headers: forwardHeaders });
      if (!upstream.ok && upstream.status !== 206) {
        return sendJson(res, 502, { error: `audio HTTP ${upstream.status}` });
      }
      res.statusCode = upstream.status;
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.setHeader(
        "Content-Type",
        upstream.headers.get("content-type") || "audio/mpeg"
      );
      const cl = upstream.headers.get("content-length");
      const cr = upstream.headers.get("content-range");
      if (cl) res.setHeader("Content-Length", cl);
      if (cr) res.setHeader("Content-Range", cr);

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.end(buf);
      return;
    }

    return sendJson(res, 404, { error: "Endpoint API tidak ditemukan" });
  } catch (err) {
    const status = err?.status || 502;
    return sendJson(res, status, {
      error: err?.message || "Layanan upstream musik gagal merespons",
    });
  }
}
