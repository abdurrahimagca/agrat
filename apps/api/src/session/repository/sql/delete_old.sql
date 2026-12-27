DELETE FROM agrat.sessions
WHERE device_id = $2 OR (user_id = $1 AND last_used_at <= now() - interval '90 days');
