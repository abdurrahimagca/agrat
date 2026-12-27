DELETE FROM agrat.devices WHERE user_id = $1 AND id =
    (SELECT device_id FROM agrat.sessions WHERE id = $2);
