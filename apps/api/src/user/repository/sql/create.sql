INSERT INTO agrat.users
    (id, username, password_verifier, recovery_verifier, kit_verifier,
     totp_secret, last_totp_step, password_locked_key, recovery_locked_key)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (username) DO NOTHING;
