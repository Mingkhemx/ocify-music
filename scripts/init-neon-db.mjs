import fs from "node:fs";
import path from "node:path";

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL.trim();
  const envPath = path.join(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, "utf8");
    const m = raw.match(/^DATABASE_URL=(.+)$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error("DATABASE_URL not found in environment or .env");
}

const connStr = loadDatabaseUrl();
const sqlEndpoint = `https://${new URL(connStr).hostname}/sql`;

async function execSql(query, params = []) {
  const resp = await fetch(sqlEndpoint, {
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
    throw new Error(`Neon SQL error ${resp.status}: ${text}`);
  }
  return JSON.parse(text);
}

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
  `CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS liked_tracks (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    track_id TEXT NOT NULL,
    track_json JSONB NOT NULL,
    liked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, track_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_liked_tracks_user_time ON liked_tracks(user_id, liked_at DESC)`,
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
  `CREATE INDEX IF NOT EXISTS idx_listening_events_user_time ON listening_events(user_id, played_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_listening_events_user_artist ON listening_events(user_id, artist)`,
  `CREATE INDEX IF NOT EXISTS idx_listening_events_user_track ON listening_events(user_id, track_id)`,
];

for (const stmt of statements) {
  await execSql(stmt);
}

const tables = await execSql(
  `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`
);
console.log("Neon schema initialized cleanly. Tables:", tables.rows.map((r) => r.table_name));
