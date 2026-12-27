UPDATE agrat.sessions SET last_used_at = now()
WHERE id = $1 AND last_used_at < now() - interval '1 day';
