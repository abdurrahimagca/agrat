UPDATE agrat.devices
SET failed_logins = failed_logins + 1, locked_until = now() + make_interval(mins => $2)
WHERE id = $1;
