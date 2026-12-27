CREATE TABLE agrat.files (
    owner uuid NOT NULL REFERENCES agrat.users(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    account_key_version integer NOT NULL CHECK (account_key_version > 0),
    revision uuid NOT NULL,
    generation integer NOT NULL CHECK (generation > 0),
    locked_key bytea NOT NULL CHECK (octet_length(locked_key) = 61),
    payload bytea NOT NULL CHECK (octet_length(payload) BETWEEN 41 AND 4194304),
    PRIMARY KEY (owner, id)
);
