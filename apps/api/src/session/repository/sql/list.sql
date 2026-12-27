SELECT id, id = $2 AS "current!",
    extract(epoch FROM created_at)::bigint AS "created_at!",
    extract(epoch FROM last_used_at)::bigint AS "last_used_at!"
FROM agrat.sessions
WHERE user_id = $1 AND last_used_at > now() - interval '90 days'
ORDER BY agrat.sessions.created_at DESC;
