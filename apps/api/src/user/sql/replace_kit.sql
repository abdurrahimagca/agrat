UPDATE agrat.users
SET kit_verifier = $2, recovery_verifier = $3,
    failed_recoveries = 0, recovery_locked_until = NULL
WHERE id = $1 AND kit_verifier IS DISTINCT FROM $2;
