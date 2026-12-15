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
  accounts: [],
};

function hashSecret(raw) {
  let h = 2166136261;
  const text = `ocify:${String(raw || "")}`;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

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
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      user:
        parsed.user && typeof parsed.user === "object" && parsed.user.email
          ? parsed.user
          : null,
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
    try {
      localStorage.setItem("ocify_theme", this.state.theme);
    } catch {
      // Ignore storage restriction.
    }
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

  getUser() {
    return this.state.user;
  }

  registerAccount({ name, email, password }) {
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPass = String(password || "");
    if (cleanName.length < 2) {
      return { ok: false, error: "Nama minimal 2 karakter." };
    }
    if (cleanEmail.length < 3) {
      return { ok: false, error: "Masukkan email atau username yang valid." };
    }
    if (cleanPass.length < 4) {
      return { ok: false, error: "Kata sandi minimal 4 karakter." };
    }
    const exists = this.state.accounts.some((acc) => acc.email === cleanEmail);
    if (exists) {
      return { ok: false, error: "Akun ini sudah terdaftar. Silakan masuk di tab Masuk." };
    }
    const account = {
      id: `usr_${Date.now().toString(36)}`,
      name: cleanName,
      email: cleanEmail,
      passHash: hashSecret(cleanPass),
      joinedAt: new Date().toISOString(),
    };
    this.state.accounts.push(account);
    this.state.user = {
      id: account.id,
      name: account.name,
      email: account.email,
      joinedAt: account.joinedAt,
    };
    this.save();
    return { ok: true, user: this.state.user };
  }

  loginAccount({ email, password }) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPass = String(password || "");
    if (!cleanEmail || !cleanPass) {
      return { ok: false, error: "Email/username dan kata sandi wajib diisi." };
    }
    const match = this.state.accounts.find((acc) => acc.email === cleanEmail);
    if (!match) {
      return {
        ok: false,
        error: "Akun belum ditemukan. Pindah ke tab Daftar untuk membuat akun baru.",
      };
    }
    if (match.passHash !== hashSecret(cleanPass)) {
      return { ok: false, error: "Kata sandi tidak cocok. Coba periksa kembali." };
    }
    this.state.user = {
      id: match.id,
      name: match.name,
      email: match.email,
      joinedAt: match.joinedAt,
    };
    this.save();
    return { ok: true, user: this.state.user };
  }

  updateProfileName(newName) {
    if (!this.state.user) return { ok: false, error: "Anda belum masuk." };
    const clean = String(newName || "").trim();
    if (clean.length < 2) return { ok: false, error: "Nama minimal 2 karakter." };
    this.state.user.name = clean;
    const acc = this.state.accounts.find((a) => a.id === this.state.user.id);
    if (acc) acc.name = clean;
    this.save();
    return { ok: true, user: this.state.user };
  }

  logoutAccount() {
    this.state.user = null;
    this.save();
  }

  getListeningStats() {
    const totalPlays = Object.values(this.state.playCounts || {}).reduce(
      (sum, entry) => sum + (Number(entry?.count) || 0),
      0
    );
    return {
      totalPlays,
      likedCount: this.state.liked.length,
      playlistCount: this.state.playlists.length,
    };
  }
}

export const store = new OcifyStore();
