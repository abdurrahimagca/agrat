INSERT INTO agrat.sessions (id, token_hash, user_id, device_id) VALUES ($1, $2, $3, $4)
RETURNING (SELECT account_key_version FROM agrat.users WHERE id = $3) AS "version!";
