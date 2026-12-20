-- agrat initial schema. IDs are UUIDv7 text, times are unix milliseconds.

CREATE TABLE users (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL UNIQUE,
  name        TEXT,
  bytes_used  INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  deleted_at  INTEGER
);

CREATE TABLE identities (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id),
  provider        TEXT NOT NULL,
  subject         TEXT NOT NULL,
  email           TEXT,
  email_verified  INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  last_used_at    INTEGER,
  UNIQUE (provider, subject)
);
CREATE INDEX identities_user ON identities (user_id);

CREATE TABLE api_tokens (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id),
  name          TEXT NOT NULL,
  token_hash    TEXT NOT NULL UNIQUE,
  scopes        TEXT NOT NULL,
  created_at    INTEGER NOT NULL,
  last_used_at  INTEGER,
  expires_at    INTEGER,
  revoked_at    INTEGER
);
CREATE INDEX api_tokens_user ON api_tokens (user_id);

CREATE TABLE spaces (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  name        TEXT NOT NULL,
  position    INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX spaces_user ON spaces (user_id, position);

CREATE TABLE items (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id),
  space_id            TEXT NOT NULL REFERENCES spaces(id),
  parent_id           TEXT REFERENCES items(id),
  area                TEXT NOT NULL CHECK (area IN ('inbox', 'library')),
  kind                TEXT NOT NULL CHECK (kind IN ('folder', 'file', 'note')),
  format              TEXT,
  name                TEXT NOT NULL,
  mime                TEXT,
  current_version_id  TEXT,
  expires_at          INTEGER,
  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL,
  deleted_at          INTEGER
);
CREATE INDEX items_space ON items (user_id, space_id, parent_id);

CREATE TABLE item_versions (
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES items(id),
  r2_key      TEXT NOT NULL,
  size        INTEGER NOT NULL,
  sha256      TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX item_versions_item ON item_versions (item_id, created_at);

CREATE TABLE collections (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  space_id    TEXT NOT NULL REFERENCES spaces(id),
  parent_id   TEXT REFERENCES collections(id),
  kind        TEXT NOT NULL CHECK (kind IN ('shelf', 'view')),
  name        TEXT NOT NULL,
  query       TEXT,
  created_at  INTEGER NOT NULL
);
CREATE INDEX collections_space ON collections (user_id, space_id);

CREATE TABLE collection_items (
  collection_id  TEXT NOT NULL REFERENCES collections(id),
  item_id        TEXT NOT NULL REFERENCES items(id),
  position       INTEGER NOT NULL,
  PRIMARY KEY (collection_id, item_id)
);

CREATE TABLE shares (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id),
  slug              TEXT NOT NULL UNIQUE,
  target_kind       TEXT NOT NULL CHECK (target_kind IN ('item', 'collection')),
  target_id         TEXT NOT NULL,
  target_anchor     TEXT,
  mode              TEXT NOT NULL CHECK (mode IN ('public', 'password')),
  password_hash     TEXT,
  show_annotations  INTEGER NOT NULL DEFAULT 1,
  allow_download    INTEGER NOT NULL DEFAULT 0,
  allow_comments    INTEGER NOT NULL DEFAULT 0,
  expires_at        INTEGER,
  revoked_at        INTEGER,
  created_at        INTEGER NOT NULL
);
CREATE INDEX shares_user ON shares (user_id);

CREATE TABLE guests (
  id            TEXT PRIMARY KEY,
  share_id      TEXT NOT NULL REFERENCES shares(id),
  display_name  TEXT NOT NULL,
  blocked_at    INTEGER,
  created_at    INTEGER NOT NULL
);
CREATE INDEX guests_share ON guests (share_id);

CREATE TABLE annotations (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users(id),
  item_id          TEXT NOT NULL REFERENCES items(id),
  kind             TEXT NOT NULL CHECK (kind IN ('highlight', 'ink', 'comment', 'image')),
  anchor           TEXT NOT NULL,
  body             TEXT,
  color            TEXT,
  parent_id        TEXT REFERENCES annotations(id),
  author_guest_id  TEXT REFERENCES guests(id),
  status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  orphaned_at      INTEGER,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL,
  deleted_at       INTEGER
);
CREATE INDEX annotations_item ON annotations (user_id, item_id);

CREATE TABLE links (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id),
  from_item_id  TEXT NOT NULL REFERENCES items(id),
  from_anchor   TEXT,
  to_item_id    TEXT NOT NULL REFERENCES items(id),
  to_anchor     TEXT,
  created_at    INTEGER NOT NULL
);
CREATE INDEX links_from ON links (user_id, from_item_id);
CREATE INDEX links_to ON links (user_id, to_item_id);

CREATE VIRTUAL TABLE item_text USING fts5 (
  item_id UNINDEXED,
  user_id UNINDEXED,
  locator UNINDEXED,
  text
);
