UPDATE agrat.users SET failed_logins = 0, locked_until = NULL WHERE id = $1;
