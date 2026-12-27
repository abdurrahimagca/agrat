UPDATE agrat.login_attempts
SET failed_logins = failed_logins + 1, last_failed_at = now(),
    locked_until = now() + make_interval(mins => $2)
WHERE name_hash = $1;
