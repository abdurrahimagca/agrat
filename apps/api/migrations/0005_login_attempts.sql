-- Wrong logins from unknown devices, for every name tried. Names without an
-- account count too, so a lock doesn't reveal which usernames exist.
CREATE TABLE agrat.login_attempts (
    name_hash bytea PRIMARY KEY,
    failed_logins integer NOT NULL DEFAULT 0,
    locked_until timestamptz,
    last_failed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_last_failed_at ON agrat.login_attempts (last_failed_at);

ALTER TABLE agrat.users DROP COLUMN failed_logins, DROP COLUMN locked_until;

-- Each device keeps only its newest session.
DELETE FROM agrat.sessions s USING agrat.sessions newer
WHERE newer.device_id = s.device_id
    AND (newer.created_at, newer.id) > (s.created_at, s.id);
DROP INDEX agrat.sessions_device_id;
ALTER TABLE agrat.sessions ADD CONSTRAINT one_session_per_device UNIQUE (device_id);
