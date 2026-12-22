CREATE TABLE shopping_tokens(vault_id TEXT PRIMARY KEY REFERENCES vaults(vault_id) ON DELETE CASCADE, token_hash TEXT UNIQUE NOT NULL,rsa_public_key TEXT NOT NULL);
CREATE TABLE sealed_shopping_inbox(id TEXT PRIMARY KEY,vault_id TEXT NOT NULL REFERENCES vaults(vault_id) ON DELETE CASCADE,envelope TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE INDEX shopping_queue ON sealed_shopping_inbox(vault_id,expires);
CREATE TABLE market_product_cache(key TEXT PRIMARY KEY, payload TEXT NOT NULL, stamp INTEGER NOT NULL);
CREATE TABLE market_promos_cache(key TEXT PRIMARY KEY, channel TEXT NOT NULL,payload TEXT NOT NULL,stamp INTEGER NOT NULL);
CREATE INDEX promo_channel ON market_promos_cache(channel,stamp);
CREATE TABLE market_channels(handle TEXT PRIMARY KEY,requested INTEGER NOT NULL, refreshed INTEGER NOT NULL);
