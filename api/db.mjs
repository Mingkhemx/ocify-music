import crypto from "node:crypto";

const PBKDF2_ITERATIONS = 100000;
const PBKDF2_KEYLEN = 32;
const SESSION_TTL_DAYS = 90;
const MAX_AVATAR_LEN = 520000;

let schemaReadyPromise = null;

function getDatabaseUrl() {
  let raw = String(process.env.DATABASE_URL || "").trim();
  if (!raw) return null;
  // Tolerate pasted quotes, `psql '...'`, or `DATABASE_URL=...` prefixes in Vercel env settings.
  const match = raw.match(/postgres(?:ql)?:\/\/[^\s'"]+/i);
  if (match) {
    raw = match[0];
  } else {
    raw = raw.replace(/^['"]+|['"]+$/g, "").trim();
  }
  try {
    new URL(raw);
    return raw;
  } catch {
    return null;
  }
}

export function isDatabaseConfigured() {
  return Boolean(getDatabaseUrl());
}

async function querySql(query, params = []) {
  const connStr = getDatabaseUrl();
  if (!connStr) {
    const err = new Error("Database cloud belum dikonfigurasi pada server ini.");
    err.status = 503;
    throw err;
  }
  const parsed = new URL(connStr);
  const endpoint = `https://${parsed.hostname}/sql`;
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Neon-Connection-String": connStr,
      "Neon-Raw-Text-Output": "false",
      "Neon-Array-Mode": "false",
    },
    body: JSON.stringify({ query, params }),
  });
  const text = await resp.text();
  if (!resp.ok) {
    const err = new Error(`Neon SQL HTTP ${resp.status}: ${text.slice(0, 220)}`);
    err.status = 502;
    throw err;
  }
  return JSON.parse(text);
}

async function ensureSchema() {
  if (!isDatabaseConfigured()) return false;
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const statements = [
        `CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          display_name TEXT NOT NULL,
          bio TEXT NOT NULL DEFAULT '',
          avatar_data TEXT NOT NULL DEFAULT '',
          preferences_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
        `CREATE TABLE IF NOT EXISTS user_sessions (
          token TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS liked_tracks (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          track_id TEXT NOT NULL,
          track_json JSONB NOT NULL,
          liked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_id, track_id)
        )`,
        `CREATE TABLE IF NOT EXISTS user_playlists (
          id TEXT NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          tracks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_id, id)
        )`,
        `CREATE TABLE IF NOT EXISTS listening_events (
          id BIGSERIAL PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          track_id TEXT NOT NULL,
          title TEXT NOT NULL,
          artist TEXT NOT NULL,
          album TEXT NOT NULL DEFAULT '',
          artwork TEXT NOT NULL DEFAULT '',
          genre TEXT NOT NULL DEFAULT '',
          source TEXT NOT NULL DEFAULT '',
          duration_sec INTEGER NOT NULL DEFAULT 0,
          listened_sec INTEGER NOT NULL DEFAULT 0,
          local_hour SMALLINT NOT NULL DEFAULT 12,
          played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
      ];
      for (const stmt of statements) {
        await querySql(stmt);
      }
      return true;
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto
    .pbkdf2Sync(String(password), salt, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, "sha256")
    .toString("hex");
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = Number.parseInt(parts[1], 10);
  const salt = parts[2];
  const expectedHex = parts[3];
  if (!Number.isFinite(iterations) || iterations < 10000 || !salt || !expectedHex) {
    return false;
  }
  const actual = crypto.pbkdf2Sync(String(password), salt, iterations, PBKDF2_KEYLEN, "sha256");
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function createRandomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}

function sanitizeUserRow(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.display_name,
    bio: row.bio || "",
    avatar: row.avatar_data || "",
    preferences: row.preferences_json && typeof row.preferences_json === "object" ? row.preferences_json : {},
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function validateAvatarData(raw) {
  if (raw === undefined || raw === null) return undefined;
  const str = String(raw).trim();
  if (!str) return "";
  if (str.length > MAX_AVATAR_LEN) {
    const err = new Error("Ukuran foto terlalu besar. Gunakan foto maksimal 350 KB.");
    err.status = 400;
    throw err;
  }
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(str)) {
    const err = new Error("Format foto profil harus JPEG, PNG, atau WebP.");
    err.status = 400;
    throw err;
  }
  return str;
}

export async function readJsonBody(req, maxBytes = 800000) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === "string") {
    return req.body.trim() ? JSON.parse(req.body) : {};
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      const err = new Error("Ukuran data permintaan terlalu besar.");
      err.status = 413;
      throw err;
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error("Format JSON permintaan tidak valid.");
    err.status = 400;
    throw err;
  }
}

function extractBearerToken(req) {
  const auth = String(req.headers.authorization || "").trim();
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return "";
}

async function createSession(userId) {
  const token = createRandomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400 * 1000).toISOString();
  await querySql(
    `INSERT INTO user_sessions (token, user_id, expires_at) VALUES ($1, $2, $3)`,
    [token, userId, expiresAt]
  );
  return token;
}

async function resolveSessionUser(req) {
  const token = extractBearerToken(req);
  if (!token) return null;
  const res = await querySql(
    `SELECT u.id, u.email, u.display_name, u.bio, u.avatar_data, u.preferences_json, u.created_at, u.updated_at
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = $1 AND s.expires_at > NOW()
     LIMIT 1`,
    [token]
  );
  if (!res.rows || res.rows.length === 0) return null;
  return { token, user: sanitizeUserRow(res.rows[0]) };
}

async function loadUserLibrary(userId) {
  const [likesRes, playlistsRes, recentRes] = await Promise.all([
    querySql(
      `SELECT track_json FROM liked_tracks WHERE user_id = $1 ORDER BY liked_at DESC LIMIT 250`,
      [userId]
    ),
    querySql(
      `SELECT id, name, tracks_json, updated_at FROM user_playlists WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 100`,
      [userId]
    ),
    querySql(
      `SELECT track_id, title, artist, album, artwork, source, duration_sec, played_at
       FROM listening_events
       WHERE user_id = $1
       ORDER BY played_at DESC
       LIMIT 60`,
      [userId]
    ),
  ]);

  const liked = (likesRes.rows || [])
    .map((r) => (typeof r.track_json === "string" ? JSON.parse(r.track_json) : r.track_json))
    .filter((t) => t && t.id);

  const playlists = (playlistsRes.rows || []).map((r) => ({
    id: r.id,
    name: r.name,
    tracks: Array.isArray(r.tracks_json)
      ? r.tracks_json
      : typeof r.tracks_json === "string"
        ? JSON.parse(r.tracks_json)
        : [],
  }));

  const seenRecent = new Set();
  const recent = [];
  for (const row of recentRes.rows || []) {
    if (!row.track_id || seenRecent.has(row.track_id)) continue;
    seenRecent.add(row.track_id);
    recent.push({
      id: row.track_id,
      title: row.title,
      artist: row.artist,
      album: row.album || "Ocify Music",
      artwork: row.artwork || "",
      source: row.source || "youtube",
      duration_sec: Number(row.duration_sec) || 0,
      stream_kind: row.source === "youtube" || row.source === "audius" ? "full" : "preview",
      audio_url: row.track_id.startsWith("yt:")
        ? `/api/stream/yt/${encodeURIComponent(row.track_id.slice(3))}`
        : "",
    });
    if (recent.length >= 24) break;
  }

  return { liked, playlists, recent };
}

async function syncLibraryToNeon(userId, payload, mergeOnly = false) {
  if (!payload || typeof payload !== "object") return;

  if (Array.isArray(payload.liked)) {
    const cleanLiked = payload.liked.filter((t) => t && typeof t.id === "string" && t.id.trim()).slice(0, 250);
    if (!mergeOnly) {
      await querySql(`DELETE FROM liked_tracks WHERE user_id = $1`, [userId]);
    }
    for (const track of cleanLiked) {
      await querySql(
        `INSERT INTO liked_tracks (user_id, track_id, track_json, liked_at)
         VALUES ($1, $2, $3::jsonb, NOW())
         ON CONFLICT (user_id, track_id) DO UPDATE SET track_json = EXCLUDED.track_json`,
        [userId, String(track.id), JSON.stringify(track)]
      );
    }
  }

  if (Array.isArray(payload.playlists)) {
    const cleanPlaylists = payload.playlists
      .filter((p) => p && typeof p.id === "string" && typeof p.name === "string")
      .slice(0, 100);
    if (!mergeOnly) {
      await querySql(`DELETE FROM user_playlists WHERE user_id = $1`, [userId]);
    }
    for (const pl of cleanPlaylists) {
      const tracks = Array.isArray(pl.tracks) ? pl.tracks.slice(0, 300) : [];
      await querySql(
        `INSERT INTO user_playlists (id, user_id, name, tracks_json, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, NOW())
         ON CONFLICT (user_id, id) DO UPDATE SET
           name = EXCLUDED.name,
           tracks_json = EXCLUDED.tracks_json,
           updated_at = NOW()`,
        [String(pl.id), userId, String(pl.name).trim().slice(0, 80) || "Playlist", JSON.stringify(tracks)]
      );
    }
  }

  if (payload.preferences && typeof payload.preferences === "object") {
    await querySql(
      `UPDATE users SET preferences_json = $2::jsonb, updated_at = NOW() WHERE id = $1`,
      [userId, JSON.stringify(payload.preferences)]
    );
  }
}

function classifyListeningVibe(peakHour) {
  if (peakHour >= 22 || peakHour < 5) {
    return {
      title: "Pendengar Larut Malam",
      subtitle: "Sesi musik Anda paling aktif saat suasana malam tenang.",
      peak_hour: peakHour,
    };
  }
  if (peakHour >= 5 && peakHour < 11) {
    return {
      title: "Penggerak Pagi",
      subtitle: "Anda paling sering membuka hari ditemani playlist favorit.",
      peak_hour: peakHour,
    };
  }
  if (peakHour >= 11 && peakHour < 17) {
    return {
      title: "Fokus Siang Hari",
      subtitle: "Musik menjadi bahan bakar utama sepanjang aktivitas siang Anda.",
      peak_hour: peakHour,
    };
  }
  return {
    title: "Penikmat Senja",
    subtitle: "Sore menuju malam adalah waktu puncak eksplorasi musik Anda.",
    peak_hour: peakHour,
  };
}

async function buildWrappedStats(userId, year) {
  const yearNum = Number.isInteger(year) && year >= 2024 && year <= 2035 ? year : new Date().getFullYear();

  const [summaryRes, artistsRes, tracksRes, hourRes, monthlyRes, countsRes] = await Promise.all([
    querySql(
      `SELECT
         COUNT(*)::int AS total_plays,
         COALESCE(SUM(CASE WHEN listened_sec > 0 THEN listened_sec ELSE GREATEST(duration_sec, 90) END), 0)::bigint AS total_seconds,
         COUNT(DISTINCT track_id)::int AS unique_tracks,
         COUNT(DISTINCT LOWER(artist))::int AS unique_artists,
         COUNT(DISTINCT DATE(played_at AT TIME ZONE 'Asia/Jakarta'))::int AS active_days
       FROM listening_events
       WHERE user_id = $1 AND EXTRACT(YEAR FROM played_at AT TIME ZONE 'Asia/Jakarta') = $2`,
      [userId, yearNum]
    ),
    querySql(
      `SELECT
         MIN(artist) AS artist,
         COUNT(*)::int AS plays,
         ROUND(COALESCE(SUM(CASE WHEN listened_sec > 0 THEN listened_sec ELSE GREATEST(duration_sec, 90) END), 0) / 60.0)::int AS minutes,
         MAX(artwork) AS artwork
       FROM listening_events
       WHERE user_id = $1 AND EXTRACT(YEAR FROM played_at AT TIME ZONE 'Asia/Jakarta') = $2 AND artist <> ''
       GROUP BY LOWER(artist)
       ORDER BY plays DESC, minutes DESC
       LIMIT 5`,
      [userId, yearNum]
    ),
    querySql(
      `SELECT
         track_id,
         MAX(title) AS title,
         MAX(artist) AS artist,
         MAX(artwork) AS artwork,
         MAX(duration_sec)::int AS duration_sec,
         COUNT(*)::int AS plays
       FROM listening_events
       WHERE user_id = $1 AND EXTRACT(YEAR FROM played_at AT TIME ZONE 'Asia/Jakarta') = $2
       GROUP BY track_id
       ORDER BY plays DESC, MAX(played_at) DESC
       LIMIT 5`,
      [userId, yearNum]
    ),
    querySql(
      `SELECT local_hour::int AS hour, COUNT(*)::int AS plays
       FROM listening_events
       WHERE user_id = $1 AND EXTRACT(YEAR FROM played_at AT TIME ZONE 'Asia/Jakarta') = $2
       GROUP BY local_hour
       ORDER BY plays DESC
       LIMIT 1`,
      [userId, yearNum]
    ),
    querySql(
      `SELECT
         EXTRACT(MONTH FROM played_at AT TIME ZONE 'Asia/Jakarta')::int AS month,
         COUNT(*)::int AS plays,
         ROUND(COALESCE(SUM(CASE WHEN listened_sec > 0 THEN listened_sec ELSE GREATEST(duration_sec, 90) END), 0) / 60.0)::int AS minutes
       FROM listening_events
       WHERE user_id = $1 AND EXTRACT(YEAR FROM played_at AT TIME ZONE 'Asia/Jakarta') = $2
       GROUP BY month
       ORDER BY month ASC`,
      [userId, yearNum]
    ),
    querySql(
      `SELECT
         (SELECT COUNT(*)::int FROM liked_tracks WHERE user_id = $1) AS liked_count,
         (SELECT COUNT(*)::int FROM user_playlists WHERE user_id = $1) AS playlist_count`,
      [userId]
    ),
  ]);

  const s = (summaryRes.rows && summaryRes.rows[0]) || {};
  const c = (countsRes.rows && countsRes.rows[0]) || {};
  const peakHour =
    hourRes.rows && hourRes.rows[0] ? Number(hourRes.rows[0].hour) : new Date().getHours();
  const totalSeconds = Number(s.total_seconds) || 0;
  const monthlyMap = new Map();
  for (const row of monthlyRes.rows || []) {
    monthlyMap.set(Number(row.month), {
      month: Number(row.month),
      plays: Number(row.plays) || 0,
      minutes: Number(row.minutes) || 0,
    });
  }
  const monthlyActivity = [];
  for (let m = 1; m <= 12; m += 1) {
    monthlyActivity.push(monthlyMap.get(m) || { month: m, plays: 0, minutes: 0 });
  }

  return {
    year: yearNum,
    total_plays: Number(s.total_plays) || 0,
    total_minutes: Math.round(totalSeconds / 60),
    unique_tracks: Number(s.unique_tracks) || 0,
    unique_artists: Number(s.unique_artists) || 0,
    active_days: Number(s.active_days) || 0,
    liked_count: Number(c.liked_count) || 0,
    playlist_count: Number(c.playlist_count) || 0,
    listening_vibe: classifyListeningVibe(peakHour),
    top_artists: (artistsRes.rows || []).map((r) => ({
      artist: r.artist,
      plays: Number(r.plays) || 0,
      minutes: Number(r.minutes) || 0,
      artwork: r.artwork || "",
    })),
    top_tracks: (tracksRes.rows || []).map((r) => ({
      track_id: r.track_id,
      title: r.title,
      artist: r.artist,
      artwork: r.artwork || "",
      duration_sec: Number(r.duration_sec) || 0,
      plays: Number(r.plays) || 0,
    })),
    monthly_activity: monthlyActivity,
  };
}

export async function handleCloudRoute(subpath, req, res, parsedUrl, sendJson) {
  const isCloudPath =
    subpath.startsWith("auth/") ||
    subpath === "profile" ||
    subpath === "library/sync" ||
    subpath === "listening" ||
    subpath === "wrapped";

  if (!isCloudPath) return false;

  if (!isDatabaseConfigured()) {
    sendJson(res, 503, {
      error: "Database Neon belum dikonfigurasi pada environment server.",
      db_connected: false,
    });
    return true;
  }

  await ensureSchema();

  if (subpath === "auth/register" && req.method === "POST") {
    const body = await readJsonBody(req);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (name.length < 2 || name.length > 60) {
      sendJson(res, 400, { error: "Nama profil minimal 2 karakter dan maksimal 60 karakter." });
      return true;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      sendJson(res, 400, { error: "Masukkan alamat email yang valid." });
      return true;
    }
    if (password.length < 6) {
      sendJson(res, 400, { error: "Kata sandi minimal 6 karakter." });
      return true;
    }

    const existing = await querySql(`SELECT id FROM users WHERE email = $1 LIMIT 1`, [email]);
    if (existing.rows && existing.rows.length > 0) {
      sendJson(res, 409, { error: "Email ini sudah terdaftar. Silakan masuk dengan akun Anda." });
      return true;
    }

    const userId = `usr_${createRandomToken(10)}`;
    const passHash = hashPassword(password);
    const inserted = await querySql(
      `INSERT INTO users (id, email, password_hash, display_name)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, display_name, bio, avatar_data, preferences_json, created_at, updated_at`,
      [userId, email, passHash, name]
    );
    const user = sanitizeUserRow(inserted.rows[0]);
    const token = await createSession(userId);

    if (body.local_library) {
      await syncLibraryToNeon(userId, body.local_library, true);
    }
    const library = await loadUserLibrary(userId);
    const wrapped = await buildWrappedStats(userId);
    sendJson(res, 201, { token, user, library, wrapped, db_connected: true });
    return true;
  }

  if (subpath === "auth/login" && req.method === "POST") {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!email || !password) {
      sendJson(res, 400, { error: "Email dan kata sandi wajib diisi." });
      return true;
    }

    const found = await querySql(
      `SELECT id, email, password_hash, display_name, bio, avatar_data, preferences_json, created_at, updated_at
       FROM users WHERE email = $1 LIMIT 1`,
      [email]
    );
    if (!found.rows || found.rows.length === 0) {
      sendJson(res, 401, { error: "Akun belum terdaftar. Silakan daftar terlebih dahulu." });
      return true;
    }
    const row = found.rows[0];
    if (!verifyPassword(password, row.password_hash)) {
      sendJson(res, 401, { error: "Kata sandi salah. Silakan periksa kembali." });
      return true;
    }

    const user = sanitizeUserRow(row);
    const token = await createSession(user.id);
    if (body.local_library) {
      await syncLibraryToNeon(user.id, body.local_library, true);
    }
    const library = await loadUserLibrary(user.id);
    const wrapped = await buildWrappedStats(user.id);
    sendJson(res, 200, { token, user, library, wrapped, db_connected: true });
    return true;
  }

  if (subpath === "auth/logout" && req.method === "POST") {
    const token = extractBearerToken(req);
    if (token) {
      await querySql(`DELETE FROM user_sessions WHERE token = $1`, [token]);
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (subpath === "auth/me" && req.method === "GET") {
    const session = await resolveSessionUser(req);
    if (!session) {
      sendJson(res, 401, { error: "Sesi tidak aktif. Silakan masuk kembali." });
      return true;
    }
    const [library, wrapped] = await Promise.all([
      loadUserLibrary(session.user.id),
      buildWrappedStats(session.user.id),
    ]);
    sendJson(res, 200, { user: session.user, library, wrapped, db_connected: true });
    return true;
  }

  if (subpath === "profile" && (req.method === "PATCH" || req.method === "POST")) {
    const session = await resolveSessionUser(req);
    if (!session) {
      sendJson(res, 401, { error: "Silakan masuk terlebih dahulu untuk mengubah profil." });
      return true;
    }
    const body = await readJsonBody(req);
    const nextName =
      body.name !== undefined ? String(body.name || "").trim() : session.user.name;
    if (nextName.length < 2 || nextName.length > 60) {
      sendJson(res, 400, { error: "Nama tampilan minimal 2 dan maksimal 60 karakter." });
      return true;
    }
    const nextBio =
      body.bio !== undefined ? String(body.bio || "").trim().slice(0, 180) : session.user.bio;
    const validatedAvatar = validateAvatarData(body.avatar);
    const nextAvatar = validatedAvatar !== undefined ? validatedAvatar : session.user.avatar;
    const nextPrefs =
      body.preferences && typeof body.preferences === "object"
        ? body.preferences
        : session.user.preferences;

    const updated = await querySql(
      `UPDATE users
       SET display_name = $2, bio = $3, avatar_data = $4, preferences_json = $5::jsonb, updated_at = NOW()
       WHERE id = $1
       RETURNING id, email, display_name, bio, avatar_data, preferences_json, created_at, updated_at`,
      [session.user.id, nextName, nextBio, nextAvatar, JSON.stringify(nextPrefs)]
    );
    sendJson(res, 200, { user: sanitizeUserRow(updated.rows[0]) });
    return true;
  }

  if (subpath === "library/sync" && req.method === "POST") {
    const session = await resolveSessionUser(req);
    if (!session) {
      sendJson(res, 401, { error: "Sesi tidak aktif." });
      return true;
    }
    const body = await readJsonBody(req);
    await syncLibraryToNeon(session.user.id, body, Boolean(body.merge));
    const library = await loadUserLibrary(session.user.id);
    sendJson(res, 200, { ok: true, library });
    return true;
  }

  if (subpath === "listening" && req.method === "POST") {
    const session = await resolveSessionUser(req);
    if (!session) {
      sendJson(res, 401, { error: "Sesi tidak aktif." });
      return true;
    }
    const body = await readJsonBody(req);
    const trackId = String(body.track_id || "").trim();
    const title = String(body.title || "").trim().slice(0, 180);
    const artist = String(body.artist || "").trim().slice(0, 140);
    if (!trackId || !title) {
      sendJson(res, 400, { error: "Data lagu tidak lengkap." });
      return true;
    }
    const album = String(body.album || "").trim().slice(0, 140);
    const artwork = String(body.artwork || "").trim().slice(0, 400);
    const genre = String(body.genre || "").trim().slice(0, 64);
    const source = String(body.source || "").trim().slice(0, 32);
    const durationSec = Math.max(0, Math.min(36000, Number.parseInt(body.duration_sec, 10) || 0));
    const listenedSec = Math.max(0, Math.min(36000, Number.parseInt(body.listened_sec, 10) || durationSec));
    const localHour = Math.max(
      0,
      Math.min(23, Number.parseInt(body.local_hour, 10) || new Date().getHours())
    );

    await querySql(
      `INSERT INTO listening_events
         (user_id, track_id, title, artist, album, artwork, genre, source, duration_sec, listened_sec, local_hour)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [session.user.id, trackId, title, artist, album, artwork, genre, source, durationSec, listenedSec, localHour]
    );
    sendJson(res, 201, { ok: true });
    return true;
  }

  if (subpath === "wrapped" && req.method === "GET") {
    const session = await resolveSessionUser(req);
    if (!session) {
      sendJson(res, 401, { error: "Silakan masuk untuk melihat Ocify Wrapped Anda." });
      return true;
    }
    const yearParam = Number.parseInt(parsedUrl.searchParams.get("year") || "", 10);
    const wrapped = await buildWrappedStats(session.user.id, yearParam);
    sendJson(res, 200, wrapped);
    return true;
  }

  sendJson(res, 405, { error: "Metode HTTP tidak diizinkan." });
  return true;
}
