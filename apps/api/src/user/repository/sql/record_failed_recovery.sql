UPDATE agrat.users
SET failed_recoveries = failed_recoveries + 1,
    recovery_locked_until = now() + make_interval(mins => $2)
WHERE id = $1;
