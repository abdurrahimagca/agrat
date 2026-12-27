SELECT s.id, s.user_id, u.username, u.account_key_version, s.device_id
FROM agrat.sessions s JOIN agrat.users u ON u.id = s.user_id
WHERE s.token_hash = $1 AND s.last_used_at > now() - interval '90 days';
