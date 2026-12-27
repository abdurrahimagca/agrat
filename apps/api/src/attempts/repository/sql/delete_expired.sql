-- Strangers can add any number of names, so old ones are removed as new ones come
-- in. Skipping rows locked by other logins avoids deadlocks.
DELETE FROM agrat.login_attempts WHERE name_hash IN (
    SELECT name_hash FROM agrat.login_attempts
    WHERE last_failed_at <= now() - interval '1 day'
    LIMIT 100 FOR UPDATE SKIP LOCKED
);
