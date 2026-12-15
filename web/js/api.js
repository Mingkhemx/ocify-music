const DEFAULT_NATIVE_API_BASE = "https://ocify-music.vercel.app";

function isNativeAppContext() {
  if (typeof window === "undefined") return false;
  if (window.Capacitor && typeof window.Capacitor.isNativePlatform === "function") {
    return Boolean(window.Capacitor.isNativePlatform());
  }
  const proto = window.location?.protocol || "";
  return proto === "capacitor:" || proto === "ionic:" || proto === "file:";
}

function getApiBase() {
  try {
    const custom = window.localStorage?.getItem("ocify_api_base")?.trim();
    if (custom && /^https?:\/\//i.test(custom)) {
      return custom.replace(/\/+$/, "");
    }
  } catch {
    // Ignore storage restriction.
  }
  return isNativeAppContext() ? DEFAULT_NATIVE_API_BASE : "";
}

function resolveUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url) || url.startsWith("data:") || url.startsWith("blob:")) {
    return url;
  }
  const base = getApiBase();
  if (!base) return url;
  return url.startsWith("/") ? `${base}${url}` : `${base}/${url}`;
}

async function requestJson(url, { method = "GET", body = null, token = "", signal } = {}) {
  const headers = {};
  if (body !== null) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(resolveUrl(url), {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
    signal,
  });
  if (!resp.ok) {
    let message = `Gagal memuat data (HTTP ${resp.status})`;
    try {
      const data = await resp.json();
      if (data && typeof data.error === "string") {
        message = data.error;
      }
    } catch {
      // Fall back to HTTP status message.
    }
    const err = new Error(message);
    err.status = resp.status;
    throw err;
  }
  return resp.json();
}

function fetchJson(url, signal) {
  return requestJson(url, { signal });
}

export const api = {
  getApiBase,
  resolveUrl,

  getHealth(signal) {
    return fetchJson("/api/health", signal);
  },

  getHome(signal) {
    return fetchJson("/api/home", signal);
  },

  getCharts(region, genre = "", signal) {
    const params = new URLSearchParams({ region });
    if (genre) params.set("genre", genre);
    return fetchJson(`/api/charts?${params.toString()}`, signal);
  },

  search(query, scope = "all", signal) {
    const params = new URLSearchParams({ q: query, scope });
    return fetchJson(`/api/search?${params.toString()}`, signal);
  },

  getAlbum(source, id, signal) {
    return fetchJson(
      `/api/album/${encodeURIComponent(source)}/${encodeURIComponent(id)}`,
      signal
    );
  },

  getArtist(id, signal) {
    return fetchJson(`/api/artist/${encodeURIComponent(id)}`, signal);
  },

  getLyrics(artist, title, durationSec, signal) {
    const params = new URLSearchParams({ artist, title });
    if (durationSec) params.set("duration", String(durationSec));
    return fetchJson(`/api/lyrics?${params.toString()}`, signal);
  },

  resolveFull(artist, title, videoId = "", signal) {
    const params = new URLSearchParams();
    if (videoId) params.set("video_id", videoId);
    if (artist) params.set("artist", artist);
    if (title) params.set("title", title);
    return fetchJson(`/api/resolve/full?${params.toString()}`, signal);
  },

  getRecommendations(profile, seed = 0, signal) {
    const params = new URLSearchParams();
    if (profile && profile.topArtists && profile.topArtists.length > 0) {
      params.set("artists", profile.topArtists.join(","));
    }
    if (profile && profile.vibe) {
      params.set("vibe", profile.vibe);
    }
    if (profile && profile.vibeQuery) {
      params.set("vibe_query", profile.vibeQuery);
    }
    if (profile && profile.excludeIds && profile.excludeIds.length > 0) {
      params.set("exclude", profile.excludeIds.slice(0, 24).join(","));
    }
    if (seed > 0) {
      params.set("seed", String(seed));
    }
    return fetchJson(`/api/recommendations?${params.toString()}`, signal);
  },

  register(payload) {
    return requestJson("/api/auth/register", { method: "POST", body: payload });
  },

  login(payload) {
    return requestJson("/api/auth/login", { method: "POST", body: payload });
  },

  logout(token) {
    return requestJson("/api/auth/logout", { method: "POST", token });
  },

  getMe(token, signal) {
    return requestJson("/api/auth/me", { method: "GET", token, signal });
  },

  updateProfile(token, payload) {
    return requestJson("/api/profile", { method: "PATCH", body: payload, token });
  },

  syncLibrary(token, payload) {
    return requestJson("/api/library/sync", { method: "POST", body: payload, token });
  },

  recordListening(token, payload) {
    return requestJson("/api/listening", { method: "POST", body: payload, token });
  },

  getWrapped(token, year, signal) {
    const q = year ? `?year=${encodeURIComponent(year)}` : "";
    return requestJson(`/api/wrapped${q}`, { method: "GET", token, signal });
  },
};
