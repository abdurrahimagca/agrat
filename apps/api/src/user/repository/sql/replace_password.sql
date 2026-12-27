UPDATE agrat.users SET password_verifier = $2, password_locked_key = $3 WHERE id = $1;
