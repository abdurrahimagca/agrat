-- Counts start over a day after the last wrong try.
INSERT INTO agrat.login_attempts AS a (name_hash) VALUES ($1)
ON CONFLICT (name_hash) DO UPDATE SET failed_logins =
    CASE WHEN a.last_failed_at > now() - interval '1 day' THEN a.failed_logins ELSE 0 END
RETURNING failed_logins, CASE WHEN locked_until > now()
    THEN ceil(extract(epoch FROM locked_until - now()))::bigint END AS login_wait;
