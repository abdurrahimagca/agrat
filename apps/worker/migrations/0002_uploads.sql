CREATE TABLE pending_uploads (
  version_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  item_id TEXT NOT NULL,
  upload_id TEXT NOT NULL,
  destination TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX pending_expiry ON pending_uploads(expires_at);
