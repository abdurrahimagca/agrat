UPDATE agrat.users SET failed_recoveries = 0, recovery_locked_until = NULL
WHERE id = $1;
