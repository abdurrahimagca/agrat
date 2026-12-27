UPDATE agrat.users
SET password_verifier = $2, recovery_verifier = $3, kit_verifier = $4,
    totp_secret = $5, last_totp_step = $6,
    failed_logins = 0, locked_until = NULL,
    failed_recoveries = 0, recovery_locked_until = NULL
WHERE id = $1 AND kit_verifier IS DISTINCT FROM $4;
