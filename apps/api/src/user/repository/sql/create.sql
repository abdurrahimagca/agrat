INSERT INTO agrat.users
    (id, username, password_verifier, recovery_verifier, kit_verifier,
     totp_secret, last_totp_step)
VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (username) DO NOTHING;
