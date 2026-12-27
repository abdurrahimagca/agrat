SELECT EXISTS (SELECT FROM agrat.users WHERE username = $1) AS "taken!";
