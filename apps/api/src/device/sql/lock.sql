SELECT failed_logins, CASE WHEN locked_until > now()
    THEN ceil(extract(epoch FROM locked_until - now()))::bigint END AS login_wait
FROM agrat.devices WHERE id = $1 AND user_id = $2 FOR UPDATE;
