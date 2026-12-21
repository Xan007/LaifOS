DROP TABLE IF EXISTS push_subscriptions;

CREATE TABLE push_subscriptions (
  id TEXT PRIMARY KEY,
  device_token_hash TEXT NOT NULL UNIQUE,
  endpoint TEXT NOT NULL UNIQUE,
  subscription_json TEXT NOT NULL,
  timezone TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('inactivity', 'daily', 'both')),
  preferred_hour INTEGER NOT NULL CHECK (preferred_hour >= 0 AND preferred_hour <= 23),
  inactivity_days INTEGER NOT NULL CHECK (inactivity_days >= 1 AND inactivity_days <= 30),
  custom_message TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  last_notified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_push_subscriptions_schedule
  ON push_subscriptions (mode, preferred_hour);
