-- Open Food Facts response cache (search 24h, product 7d)
CREATE TABLE IF NOT EXISTS off_cache (
  key TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_off_cache_expires ON off_cache(expires_at);
