-- Workspaces are not stored here. They live in each person's browser. See DATABASE.md.
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Site-wide AI budget, one row a day.
CREATE TABLE ai_days (
  day TEXT PRIMARY KEY, neurons INTEGER NOT NULL DEFAULT 0, requests INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0, ms INTEGER NOT NULL DEFAULT 0
);
-- Budget for each person. "who" is a user id or a hash of the address with a salt that is deleted daily.
CREATE TABLE ai_people (
  day TEXT NOT NULL, who TEXT NOT NULL, neurons INTEGER NOT NULL DEFAULT 0,
  minute INTEGER NOT NULL DEFAULT 0, in_minute INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, who)
) WITHOUT ROWID;

-- Totals only: no visitor, session or content.
CREATE TABLE events (day TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, name)) WITHOUT ROWID;

CREATE TABLE users (
  id TEXT PRIMARY KEY, provider TEXT NOT NULL, provider_id TEXT NOT NULL, name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '', email_verified INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
  UNIQUE (provider, provider_id)
);
CREATE TABLE sessions (id_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE backups (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, workspace_id TEXT NOT NULL,
  name TEXT NOT NULL, body TEXT NOT NULL, size INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (user_id, workspace_id)
);
CREATE TABLE shares (
  id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX shares_user ON shares(user_id);
CREATE TABLE reviews (
  id TEXT PRIMARY KEY, share_id TEXT NOT NULL REFERENCES shares(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vote TEXT NOT NULL CHECK (vote IN ('approve', 'comment', 'reject')), note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, UNIQUE (share_id, user_id)
);
CREATE INDEX reviews_user ON reviews(user_id);
