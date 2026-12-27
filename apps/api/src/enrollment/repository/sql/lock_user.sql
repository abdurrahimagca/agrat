SELECT id FROM agrat.users WHERE id =
    (SELECT user_id FROM agrat.enrollments WHERE token_hash = $1)
FOR UPDATE;
