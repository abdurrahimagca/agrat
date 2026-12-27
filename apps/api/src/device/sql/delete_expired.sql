DELETE FROM agrat.devices
WHERE user_id = $1 AND last_login_at <= now() - interval '400 days';
