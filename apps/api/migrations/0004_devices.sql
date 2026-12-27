-- Devices that signed in before. Each has its own count of wrong logins, so
-- strangers who lock the account don't lock out its owner.
CREATE TABLE agrat.devices (
    id uuid PRIMARY KEY,
    token_hash bytea NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES agrat.users ON DELETE CASCADE,
    failed_logins integer NOT NULL DEFAULT 0,
    locked_until timestamptz,
    last_login_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX devices_user_id ON agrat.devices (user_id);

-- Every session belongs to a device. Older ones have none, so they sign in again.
DELETE FROM agrat.sessions;
ALTER TABLE agrat.sessions
    ADD COLUMN device_id uuid NOT NULL REFERENCES agrat.devices ON DELETE CASCADE;
CREATE INDEX sessions_device_id ON agrat.sessions (device_id);
