DELETE FROM agrat.sessions
WHERE user_id = $1 AND last_used_at <= now() - interval '90 days';
