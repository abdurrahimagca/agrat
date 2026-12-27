-- Existing numeric IDs remain valid usernames. Keep the old column values
-- unchanged because they bind password verifiers and sealed TOTP secrets.
ALTER TABLE agrat.users RENAME COLUMN account_id TO username;
ALTER TABLE agrat.enrollments RENAME COLUMN account_id TO username;
-- Pending enrollments were authorized under the previous recovery policy.
DELETE FROM agrat.enrollments;
ALTER TABLE agrat.users
    ADD CONSTRAINT username_format CHECK (username ~ '^[a-z0-9_]{3,32}$'),
    ADD COLUMN kit_verifier bytea,
    ADD COLUMN failed_recoveries integer NOT NULL DEFAULT 0,
    ADD COLUMN recovery_locked_until timestamptz;
-- A NULL kit verifier disables old single-key recovery until the owner
-- signs in and rotates the kit.
