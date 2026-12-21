CREATE TABLE share_limits (
  bucket TEXT PRIMARY KEY,
  window INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
CREATE INDEX share_limits_window ON share_limits(window);
