import { api } from "./api.js";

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
  user: null,
  authToken: "",
  wrapped: null,
  cloudSyncedAt: "",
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
      authToken: typeof parsed.authToken === "string" ? parsed.authToken : "",
      user:
        parsed.user && typeof parsed.user === "object" && parsed.user.email
          ? parsed.user
          : null,
      wrapped:
        parsed.wrapped && typeof parsed.wrapped === "object" ? parsed.wrapped : null,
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

const VIBE_RULES = [
  {
    id: "dj",
    label: "DJ & Remix",
    query: "DJ Remix Full Bass Viral Terbaru",
    keywords: ["dj ", "remix", "jedag", "mengkane", "full bass", "slow bass", "horeg", "breakbeat", "funkot", "fyp"],
  },
  {
    id: "koplo",
    label: "Dangdut Koplo",
    query: "Dangdut Koplo Viral Terbaru",
    keywords: ["koplo", "dangdut", "adella", "ambyar", "campursari", "denny caknan", "happy asmara", "yeni inka", "shinta"],
  },
  {
    id: "phonk",
    label: "Phonk & Slowed",
    query: "Brazilian Phonk Drift Slowed Reverb",
    keywords: ["phonk", "drift", "slowed", "reverb", "sped up", "brazilian"],
  },
  {
    id: "kpop",
    label: "K-Pop",
    query: "K-Pop Hits Official Audio",
    keywords: ["k-pop", "kpop", "bts", "blackpink", "newjeans", "aespa", "seventeen", "jeonghan", "stray kids", "twice", "ive", "jungkook"],
  },
  {
    id: "jpop",
    label: "J-Pop & Anime",
    query: "J-Pop Hits Official Audio",
    keywords: ["j-pop", "jpop", "yoasobi", "kenshi", "ado", "anime", "ryosuke", "vaundy", "fujii kaze"],
  },
  {
    id: "lofi",
    label: "Lo-Fi & Chill",
    query: "Lo-Fi Chill Beats Study",
    keywords: ["lo-fi", "lofi", "chill", "study", "ambient", "sleep", "relaxing", "beats"],
  },
  {
    id: "acoustic",
    label: "Akustik & Cover",
    query: "Acoustic Cover Indonesia Santai",
    keywords: ["acoustic", "akustik", "cover", "unplugged", "fingerstyle", "gitar"],
  },
  {
    id: "indie",
    label: "Indie Indonesia",
    query: "Indie Pop Indonesia Terbaik",
    keywords: ["indie", "hindia", "feast", "nadin", "pamungkas", "fourtwnty", "payung teduh", "reality club", "kunto aji", "sal priadi", "bernadya", "tulus"],
  },
  {
    id: "edm",
    label: "Electronic & EDM",
    query: "Electronic EDM Dance Hits",
    keywords: ["electronic", "edm", "house", "techno", "trance", "dubstep", "skrillex", "club", "festival", "dnb"],
  },
  {
    id: "hiphop",
    label: "Hip-Hop & R&B",
    query: "Hip-Hop R&B Hits",
    keywords: ["hip-hop", "hiphop", "rap", "r&b", "rnb", "trap", "soul"],
  },
  {
    id: "rock",
    label: "Rock & Alternative",
    query: "Alternative Rock Hits",
    keywords: ["rock", "metal", "punk", "alternative", "grunge"],
  },
  {
    id: "jazz",
    label: "Jazz & Lounge",
    query: "Smooth Jazz Lounge",
    keywords: ["jazz", "bossa", "swing", "sax"],
  },
  {
    id: "pop",
    label: "Pop Hits",
    query: "Pop Indonesia Terbaru Hits",
    keywords: ["pop", "ballad", "galau", "cinta", "single"],
  },
];

const GENERIC_ARTISTS = new Set([
  "artis",
  "artis audius",
  "youtube music",
  "various artists",
  "unknown",
  "single",
]);

function detectTrackVibes(track) {
  const haystack = ` ${(track.title || "").toLowerCase()} ${(track.artist || "").toLowerCase()} ${(track.genre || "").toLowerCase()} `;
  const hits = [];
  for (const rule of VIBE_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      hits.push(rule.id);
    }
  }
  return hits;
}

class OcifyStore extends EventTarget {
  constructor() {
    super();
    this.state = loadState();
    this.cloudSyncTimer = 0;
    this.cloudConnected = false;
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota errors in private browsing mode.
    }
    this.dispatchEvent(new CustomEvent("change", { detail: this.state }));
  }

  buildSyncPayload(merge = false) {
    return {
      merge,
      liked: this.state.liked.slice(0, 250),
      playlists: this.state.playlists.slice(0, 100),
      preferences: {
        theme: this.state.theme,
        eqPreset: this.state.eqPreset,
        eqGains: this.state.eqGains,
      },
    };
  }

  scheduleCloudSync() {
    if (!this.state.authToken || !this.state.user) return;
    if (this.cloudSyncTimer) clearTimeout(this.cloudSyncTimer);
    this.cloudSyncTimer = window.setTimeout(() => {
      this.cloudSyncTimer = 0;
      api
        .syncLibrary(this.state.authToken, this.buildSyncPayload(false))
        .then(() => {
          this.cloudConnected = true;
          this.state.cloudSyncedAt = new Date().toISOString();
          this.save();
        })
        .catch(() => {
          // Keep local changes intact; retry on next mutation or reload.
        });
    }, 650);
  }

  applyCloudBundle({ user, library, wrapped }) {
    if (user) {
      this.state.user = user;
      if (user.preferences && typeof user.preferences === "object") {
        if (user.preferences.theme === "light" || user.preferences.theme === "dark") {
          this.state.theme = user.preferences.theme;
          try {
            localStorage.setItem("ocify_theme", this.state.theme);
          } catch {
            // Ignore storage restriction.
          }
        }
        if (Array.isArray(user.preferences.eqGains) && user.preferences.eqGains.length === 5) {
          this.state.eqGains = user.preferences.eqGains;
        }
        if (typeof user.preferences.eqPreset === "string") {
          this.state.eqPreset = user.preferences.eqPreset;
        }
      }
    }
    if (library && typeof library === "object") {
      if (Array.isArray(library.liked)) this.state.liked = library.liked;
      if (Array.isArray(library.playlists)) this.state.playlists = library.playlists;
      if (Array.isArray(library.recent) && library.recent.length > 0) {
        const merged = [...library.recent];
        const seen = new Set(merged.map((t) => t.id));
        for (const localItem of this.state.recent) {
          if (localItem && localItem.id && !seen.has(localItem.id)) {
            seen.add(localItem.id);
            merged.push(localItem);
          }
        }
        this.state.recent = merged.slice(0, 40);
      }
    }
    if (wrapped && typeof wrapped === "object") {
      this.state.wrapped = wrapped;
    }
    this.cloudConnected = true;
    this.state.cloudSyncedAt = new Date().toISOString();
    this.save();
  }

  async hydrateCloudSession() {
    if (!this.state.authToken) return null;
    try {
      const data = await api.getMe(this.state.authToken);
      this.applyCloudBundle(data);
      return data;
    } catch (err) {
      if (err && err.status === 401) {
        this.state.authToken = "";
        this.state.user = null;
        this.state.wrapped = null;
        this.save();
      }
      return null;
    }
  }

  async refreshWrapped(year) {
    if (!this.state.authToken) return null;
    const data = await api.getWrapped(this.state.authToken, year);
    this.state.wrapped = data;
    this.cloudConnected = true;
    this.save();
    return data;
  }

  setTheme(theme) {
    this.state.theme = theme === "light" ? "light" : "dark";
    try {
      localStorage.setItem("ocify_theme", this.state.theme);
    } catch {
      // Ignore storage restriction.
    }
    this.save();
    this.scheduleCloudSync();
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
    this.scheduleCloudSync();
  }

  isLiked(trackId) {
    return this.state.liked.some((t) => t.id === trackId);
  }

  toggleLike(track) {
    const idx = this.state.liked.findIndex((t) => t.id === track.id);
    if (idx >= 0) {
      this.state.liked.splice(idx, 1);
      this.save();
      this.scheduleCloudSync();
      return false;
    }
    this.state.liked.unshift(track);
    this.save();
    this.scheduleCloudSync();
    return true;
  }

  recordPlay(track) {
    if (!track || !track.id) return;
    this.state.recent = [
      track,
      ...this.state.recent.filter((item) => item.id !== track.id),
    ].slice(0, 40);
    const prev = Number(this.state.playCounts[track.id]) || 0;
    this.state.playCounts[track.id] = prev + 1;
    this.save();

    if (this.state.authToken && this.state.user) {
      const vibes = detectTrackVibes(track);
      api
        .recordListening(this.state.authToken, {
          track_id: track.id,
          title: track.title || "Tanpa Judul",
          artist: track.artist || "Ocify Music",
          album: track.album || "Ocify Music",
          artwork: track.artwork || "",
          genre: track.genre || vibes[0] || "",
          source: track.source || "",
          duration_sec: Math.round(Number(track.duration_sec) || 0),
          listened_sec: Math.round(Number(track.duration_sec) || 90),
          local_hour: new Date().getHours(),
        })
        .catch(() => {
          // Non-blocking telemetry for Ocify Wrapped.
        });
    }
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

  getTasteProfile() {
    const artistScores = new Map();
    const artistDisplay = new Map();
    const vibeScores = new Map();
    const excludeIds = new Set();
    let totalSignals = 0;

    const addWeight = (track, weight) => {
      if (!track || !track.id) return;
      totalSignals += 1;
      excludeIds.add(track.id);

      const rawArtist = (track.artist || "").trim();
      const artistKey = rawArtist.toLowerCase();
      if (rawArtist.length >= 2 && !GENERIC_ARTISTS.has(artistKey)) {
        artistScores.set(artistKey, (artistScores.get(artistKey) || 0) + weight);
        if (!artistDisplay.has(artistKey)) {
          artistDisplay.set(artistKey, rawArtist);
        }
      }

      for (const vibeId of detectTrackVibes(track)) {
        vibeScores.set(vibeId, (vibeScores.get(vibeId) || 0) + weight);
      }
    };

    this.state.recent.forEach((track, idx) => {
      const plays = Number(this.state.playCounts[track.id]) || 1;
      const recencyBonus = idx < 5 ? 1.5 : 0.4;
      addWeight(track, plays * 2 + recencyBonus);
    });

    this.state.liked.forEach((track) => addWeight(track, 4));
    this.state.playlists.forEach((pl) => {
      (pl.tracks || []).forEach((track) => addWeight(track, 3));
    });

    const topArtists = [...artistScores.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([key]) => artistDisplay.get(key));

    const sortedVibes = [...vibeScores.entries()].sort((a, b) => b[1] - a[1]);
    const topVibeRule = sortedVibes.length > 0
      ? VIBE_RULES.find((r) => r.id === sortedVibes[0][0]) || null
      : null;

    let summaryReason =
      "Pilihan populer terkurasi untuk mulai mendengarkan. Putar atau sukai beberapa lagu agar rekomendasi otomatis mengikuti selera Anda.";
    if (totalSignals > 0) {
      if (topArtists.length >= 2 && topVibeRule) {
        summaryReason = `Karena Anda sering mendengar ${topArtists[0]}, ${topArtists[1]}, dan nuansa ${topVibeRule.label}.`;
      } else if (topArtists.length >= 1 && topVibeRule) {
        summaryReason = `Karena Anda sering mendengar ${topArtists[0]} dan nuansa ${topVibeRule.label}.`;
      } else if (topArtists.length >= 2) {
        summaryReason = `Dipilih dari kebiasaan dengar Anda terhadap ${topArtists[0]} dan ${topArtists[1]}.`;
      } else if (topArtists.length === 1) {
        summaryReason = `Dipilih khusus berdasarkan lagu ${topArtists[0]} yang Anda dengarkan.`;
      } else if (topVibeRule) {
        summaryReason = `Diracik sesuai nuansa ${topVibeRule.label} yang sering Anda putar.`;
      }
    }

    return {
      hasHistory: totalSignals > 0,
      topArtists,
      vibe: topVibeRule ? topVibeRule.id : "",
      vibeLabel: topVibeRule ? topVibeRule.label : "",
      vibeQuery: topVibeRule ? topVibeRule.query : "",
      excludeIds: [...excludeIds].slice(0, 30),
      summaryReason,
    };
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
    this.scheduleCloudSync();
    return playlist;
  }

  deletePlaylist(playlistId) {
    this.state.playlists = this.state.playlists.filter((p) => p.id !== playlistId);
    this.save();
    this.scheduleCloudSync();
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
    this.scheduleCloudSync();
    return true;
  }

  removeTrackFromPlaylist(playlistId, trackId) {
    const pl = this.getPlaylist(playlistId);
    if (!pl) return;
    pl.tracks = pl.tracks.filter((t) => t.id !== trackId);
    this.save();
    this.scheduleCloudSync();
  }

  moveTrackInPlaylist(playlistId, index, delta) {
    const pl = this.getPlaylist(playlistId);
    if (!pl) return;
    const target = index + delta;
    if (target < 0 || target >= pl.tracks.length) return;
    const [moved] = pl.tracks.splice(index, 1);
    pl.tracks.splice(target, 0, moved);
    this.save();
    this.scheduleCloudSync();
  }

  getUser() {
    return this.state.user;
  }

  getAuthToken() {
    return this.state.authToken || "";
  }

  async registerAccount({ name, email, password }) {
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPass = String(password || "");
    if (cleanName.length < 2) {
      return { ok: false, error: "Nama minimal 2 karakter." };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: "Masukkan alamat email yang valid (contoh: nama@email.com)." };
    }
    if (cleanPass.length < 6) {
      return { ok: false, error: "Kata sandi minimal 6 karakter." };
    }
    try {
      const data = await api.register({
        name: cleanName,
        email: cleanEmail,
        password: cleanPass,
        local_library: this.buildSyncPayload(true),
      });
      this.state.authToken = data.token;
      this.applyCloudBundle(data);
      return { ok: true, user: this.state.user };
    } catch (err) {
      return { ok: false, error: err.message || "Gagal mendaftar akun ke database." };
    }
  }

  async loginAccount({ email, password }) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPass = String(password || "");
    if (!cleanEmail || !cleanPass) {
      return { ok: false, error: "Email dan kata sandi wajib diisi." };
    }
    try {
      const data = await api.login({
        email: cleanEmail,
        password: cleanPass,
        local_library: this.buildSyncPayload(true),
      });
      this.state.authToken = data.token;
      this.applyCloudBundle(data);
      return { ok: true, user: this.state.user };
    } catch (err) {
      return { ok: false, error: err.message || "Gagal masuk ke akun Anda." };
    }
  }

  async updateProfile({ name, bio, avatar }) {
    if (!this.state.user || !this.state.authToken) {
      return { ok: false, error: "Anda belum masuk ke akun cloud." };
    }
    const payload = {};
    if (name !== undefined) {
      const clean = String(name || "").trim();
      if (clean.length < 2) return { ok: false, error: "Nama minimal 2 karakter." };
      payload.name = clean;
    }
    if (bio !== undefined) {
      payload.bio = String(bio || "").trim().slice(0, 180);
    }
    if (avatar !== undefined) {
      payload.avatar = avatar;
    }
    try {
      const data = await api.updateProfile(this.state.authToken, payload);
      if (data.user) {
        this.state.user = data.user;
        this.state.cloudSyncedAt = new Date().toISOString();
        this.save();
      }
      return { ok: true, user: this.state.user };
    } catch (err) {
      return { ok: false, error: err.message || "Gagal memperbarui profil." };
    }
  }

  async logoutAccount() {
    const token = this.state.authToken;
    this.state.user = null;
    this.state.authToken = "";
    this.state.wrapped = null;
    this.cloudConnected = false;
    this.save();
    if (token) {
      api.logout(token).catch(() => {});
    }
  }

  getListeningStats() {
    if (this.state.wrapped && typeof this.state.wrapped.total_plays === "number") {
      return {
        totalPlays: this.state.wrapped.total_plays,
        totalMinutes: this.state.wrapped.total_minutes || 0,
        uniqueArtists: this.state.wrapped.unique_artists || 0,
        likedCount: this.state.liked.length,
        playlistCount: this.state.playlists.length,
      };
    }
    const totalPlays = Object.values(this.state.playCounts || {}).reduce(
      (sum, entry) => sum + (typeof entry === "number" ? entry : Number(entry?.count) || 0),
      0
    );
    return {
      totalPlays,
      totalMinutes: Math.round(totalPlays * 3.2),
      uniqueArtists: new Set(this.state.recent.map((t) => (t.artist || "").toLowerCase()).filter(Boolean)).size,
      likedCount: this.state.liked.length,
      playlistCount: this.state.playlists.length,
    };
  }
}

export const store = new OcifyStore();
