DELETE FROM agrat.enrollments WHERE token_hash = $1 AND expires_at > now()
RETURNING invite_hash, user_id, username, totp_secret;
