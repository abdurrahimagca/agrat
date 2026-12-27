CREATE TABLE agrat.uploads (
    owner uuid NOT NULL REFERENCES agrat.users(id) ON DELETE CASCADE,
    file_id uuid NOT NULL,
    upload_id uuid NOT NULL UNIQUE,
    chunks integer NOT NULL CHECK (chunks BETWEEN 1 AND 32),
    PRIMARY KEY (owner, file_id)
);
