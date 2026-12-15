async function fetchJson(url, signal) {
  const resp = await fetch(url, { signal });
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
    throw new Error(message);
  }
  return resp.json();
}

export const api = {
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
};
