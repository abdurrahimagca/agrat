SELECT id, password_verifier, recovery_verifier, kit_verifier,
    password_locked_key, recovery_locked_key, totp_secret,
    last_totp_step, failed_recoveries,
    CASE WHEN recovery_locked_until > now()
        THEN ceil(extract(epoch FROM recovery_locked_until - now()))::bigint
        END AS recovery_wait
FROM agrat.users WHERE username = $1 FOR UPDATE;
