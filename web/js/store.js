const STORAGE_KEY = "ocify_state_v1";

const DEFAULT_STATE = {
  theme: "dark",
  sidebarCollapsed: false,
  volume: 0.85,
  shuffle: false,
  repeat: "off",
  eqPreset: "Datar",
  eqGains: [0, 0, 0, 0, 0],
  liked: [],
  playlists: [],
  recent: [],
  playCounts: {},
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      liked: Array.isArray(parsed.liked) ? parsed.liked : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
      recent: Array.isArray(parsed.recent) ? parsed.recent : [],
      playCounts:
        parsed.playCounts && typeof parsed.playCounts === "object" && !Array.isArray(parsed.playCounts)
          ? parsed.playCounts
          : {},
      eqGains:
        Array.isArray(parsed.eqGains) && parsed.eqGains.length === 5
          ? parsed.eqGains
          : [0, 0, 0, 0, 0],
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

class OcifyStore extends EventTarget {
  constructor() {
    super();
    this.state = loadState();
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota errors in private browsing mode.
    }
    this.dispatchEvent(new CustomEvent("change", { detail: this.state }));
  }

  setTheme(theme) {
    this.state.theme = theme === "light" ? "light" : "dark";
    this.save();
  }

  setSidebarCollapsed(collapsed) {
    this.state.sidebarCollapsed = Boolean(collapsed);
    this.save();
  }

  setVolume(volume) {
    this.state.volume = Math.max(0, Math.min(1, Number(volume) || 0));
    this.save();
  }

  setShuffle(enabled) {
    this.state.shuffle = Boolean(enabled);
    this.save();
  }

  setRepeat(mode) {
    if (["off", "all", "one"].includes(mode)) {
      this.state.repeat = mode;
      this.save();
    }
  }

  setEq(preset, gains) {
    this.state.eqPreset = preset;
    this.state.eqGains = gains.map((g) => Math.max(-12, Math.min(12, Number(g) || 0)));
    this.save();
  }

  isLiked(trackId) {
    return this.state.liked.some((t) => t.id === trackId);
  }

  toggleLike(track) {
    const idx = this.state.liked.findIndex((t) => t.id === track.id);
    if (idx >= 0) {
      this.state.liked.splice(idx, 1);
      this.save();
      return false;
    }
    this.state.liked.unshift(track);
    this.save();
    return true;
  }

  recordPlay(track) {
    this.state.recent = [
      track,
      ...this.state.recent.filter((item) => item.id !== track.id),
    ].slice(0, 40);
    const prev = Number(this.state.playCounts[track.id]) || 0;
    this.state.playCounts[track.id] = prev + 1;
    this.save();
  }

  getTopPlayed(limit = 6) {
    return this.state.recent
      .map((track, recencyIdx) => ({
        track,
        plays: Number(this.state.playCounts[track.id]) || 1,
        recencyIdx,
      }))
      .sort((a, b) => b.plays - a.plays || a.recencyIdx - b.recencyIdx)
      .slice(0, limit);
  }

  createPlaylist(name) {
    const clean = name.trim();
    if (!clean) return null;
    const playlist = {
      id: `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      createdAt: new Date().toISOString(),
      tracks: [],
    };
    this.state.playlists.unshift(playlist);
    this.save();
    return playlist;
  }

  deletePlaylist(playlistId) {
    this.state.playlists = this.state.playlists.filter((p) => p.id !== playlistId);
    this.save();
  }

  getPlaylist(playlistId) {
    return this.state.playlists.find((p) => p.id === playlistId) || null;
  }

  addTrackToPlaylist(playlistId, track) {
    const pl = this.getPlaylist(playlistId);
    if (!pl) return false;
    if (pl.tracks.some((t) => t.id === track.id)) return false;
    pl.tracks.push(track);
    this.save();
    return true;
  }

  removeTrackFromPlaylist(playlistId, trackId) {
    const pl = this.getPlaylist(playlistId);
    if (!pl) return;
    pl.tracks = pl.tracks.filter((t) => t.id !== trackId);
    this.save();
  }

  moveTrackInPlaylist(playlistId, index, delta) {
    const pl = this.getPlaylist(playlistId);
    if (!pl) return;
    const target = index + delta;
    if (target < 0 || target >= pl.tracks.length) return;
    const [moved] = pl.tracks.splice(index, 1);
    pl.tracks.splice(target, 0, moved);
    this.save();
  }
}

export const store = new OcifyStore();
