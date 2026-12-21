-- Uploads
CREATE TABLE pending_uploads (
  version_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  item_id TEXT NOT NULL,
  upload_id TEXT NOT NULL,
  destination TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX pending_expiry ON pending_uploads(expires_at);

-- Search index
ALTER TABLE items ADD COLUMN indexed_version_id TEXT;
CREATE TRIGGER invalidate_text AFTER UPDATE OF current_version_id ON items
WHEN NEW.current_version_id IS NOT OLD.current_version_id
BEGIN
  DELETE FROM item_text WHERE item_id=NEW.id AND user_id=NEW.user_id;
  UPDATE items SET indexed_version_id=NULL WHERE id=NEW.id;
END;

-- Share rate limits
CREATE TABLE share_limits (
  bucket TEXT PRIMARY KEY,
  window INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
CREATE INDEX share_limits_window ON share_limits(window);
