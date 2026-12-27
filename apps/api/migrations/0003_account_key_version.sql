ALTER TABLE agrat.users ADD COLUMN account_key_version integer NOT NULL DEFAULT 1
    CHECK (account_key_version > 0);
