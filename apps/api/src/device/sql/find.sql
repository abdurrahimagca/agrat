SELECT id FROM agrat.devices
WHERE token_hash = $1 AND last_login_at > now() - interval '400 days';
