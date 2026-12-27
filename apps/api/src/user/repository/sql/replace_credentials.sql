UPDATE agrat.users
SET password_verifier = $2, recovery_verifier = $3, kit_verifier = $4,
    totp_secret = $5, last_totp_step = $6,
    password_locked_key = $7, recovery_locked_key = $8,
    failed_recoveries = 0, recovery_locked_until = NULL
WHERE id = $1 AND kit_verifier <> $4;
