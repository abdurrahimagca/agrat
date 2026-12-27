SELECT code_hash FROM agrat.invites WHERE code_hash =
    (SELECT invite_hash FROM agrat.enrollments WHERE token_hash = $1)
FOR UPDATE;
