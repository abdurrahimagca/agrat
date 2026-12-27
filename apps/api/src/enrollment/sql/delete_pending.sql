DELETE FROM agrat.enrollments WHERE invite_hash = $1 OR user_id = $2;
