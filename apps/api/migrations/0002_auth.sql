-- An invite is deleted when an account is created from it, so nothing links the two.
CREATE TABLE agrat.invites (
    code_hash bytea PRIMARY KEY,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
);

CREATE TABLE agrat.users (
    id uuid PRIMARY KEY,
    account_id text NOT NULL UNIQUE,
    password_verifier bytea NOT NULL,
    recovery_verifier bytea NOT NULL,
    totp_secret bytea NOT NULL,
    last_totp_step bigint NOT NULL,
    failed_logins integer NOT NULL DEFAULT 0,
    locked_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- A signup or recovery waiting for its first authenticator code.
-- Signups have an invite, recoveries have a user.
CREATE TABLE agrat.enrollments (
    token_hash bytea PRIMARY KEY,
    invite_hash bytea UNIQUE REFERENCES agrat.invites ON DELETE CASCADE,
    user_id uuid UNIQUE REFERENCES agrat.users ON DELETE CASCADE,
    account_id text NOT NULL,
    totp_secret bytea NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
    CHECK (num_nonnulls(invite_hash, user_id) = 1)
);

CREATE TABLE agrat.sessions (
    id uuid PRIMARY KEY,
    token_hash bytea NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES agrat.users ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    -- Updated at most once a day.
    last_used_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id ON agrat.sessions (user_id);
