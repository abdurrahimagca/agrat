SELECT code_hash FROM agrat.invites WHERE code_hash = $1 AND expires_at > now()
FOR UPDATE;
