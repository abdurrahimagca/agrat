-- An invite is deleted when an account is created from it, so nothing links the two.
CREATE TABLE agrat.invites (
    code_hash bytea PRIMARY KEY,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
);

CREATE TABLE agrat.users (
    id uuid PRIMARY KEY,
    username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,32}$'),
    password_verifier bytea NOT NULL,
    kit_verifier bytea NOT NULL,
    recovery_verifier bytea NOT NULL,
    -- The same account key, locked on the device with the password and with the
    -- recovery kit and answer. The server can't open either. Encrypted once more with
    -- a key from AUTH_SECRET, so a copy of the database can't be used to test passwords.
    password_locked_key bytea NOT NULL CHECK (octet_length(password_locked_key) = 100),
    recovery_locked_key bytea NOT NULL CHECK (octet_length(recovery_locked_key) = 100),
    totp_secret bytea NOT NULL,
    last_totp_step bigint NOT NULL,
    failed_recoveries integer NOT NULL DEFAULT 0,
    recovery_locked_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- A signup or recovery waiting for its first authenticator code.
-- Signups have an invite, recoveries have a user.
CREATE TABLE agrat.enrollments (
    token_hash bytea PRIMARY KEY,
    invite_hash bytea UNIQUE REFERENCES agrat.invites ON DELETE CASCADE,
    user_id uuid UNIQUE REFERENCES agrat.users ON DELETE CASCADE,
    username text NOT NULL,
    totp_secret bytea NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
    CHECK (num_nonnulls(invite_hash, user_id) = 1)
);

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

CREATE TABLE agrat.sessions (
    id uuid PRIMARY KEY,
    token_hash bytea NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES agrat.users ON DELETE CASCADE,
    -- Each device keeps only its newest session.
    device_id uuid NOT NULL UNIQUE REFERENCES agrat.devices ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    -- Updated at most once a day.
    last_used_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id ON agrat.sessions (user_id);

-- Wrong logins from unknown devices, for every name tried. Names without an
-- account count too, so a lock doesn't reveal which usernames exist.
CREATE TABLE agrat.login_attempts (
    name_hash bytea PRIMARY KEY,
    failed_logins integer NOT NULL DEFAULT 0,
    locked_until timestamptz,
    last_failed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_last_failed_at ON agrat.login_attempts (last_failed_at);
