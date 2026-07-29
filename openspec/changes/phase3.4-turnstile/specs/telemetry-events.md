# Spec: Telemetry Events for Turnstile

## Affected Files

- `worker/src/services/telemetry.ts` (no code changes needed)
- `worker/src/routes/ingest.ts` (new `trackIngest` calls)

## Requirements

### R1: New Status Values

The existing `trackIngest` function accepts a `status` string. Two new values are used:

| Status | Meaning | Analytics Engine blob[1] |
|--------|---------|-------------------------|
| `turnstile_pass` | Token present and verified successfully | `turnstile_pass` |
| `turnstile_fail` | Token present but verification failed | `turnstile_fail` |

### R2: No Code Changes to telemetry.ts

The `trackIngest` function already accepts arbitrary `status` strings. No structural changes are needed. The new values are simply new conventions.

### R3: Error Field

For `turnstile_fail`, the `error` field in `trackIngest` should contain the Siteverify error codes (e.g., `"invalid-input-response"`, `"timeout-or-duplicate"`).

### R4: Cron Aggregation Impact

The `daily-aggregation.ts` cron job queries Analytics Engine and groups by status. The new `turnstile_fail` events will naturally appear in the aggregation. No code changes needed to the cron — it already handles arbitrary status values.

However, `turnstile_pass` is a supplementary event (the request continues and gets a final status like `queued`). The cron should **not** double-count these. Since the cron groups by `blob2` (status) and counts `double1` (which is always 1), `turnstile_pass` events would be counted separately from `queued` events, which is correct — they represent different stages.

### R5: Dashboard Queries

Example SQL for monitoring bot rejection rates:

```sql
SELECT
    blob2 AS status,
    SUM(_sample_interval * double1) AS count
FROM rpr_lead_events
WHERE
    blob1 = 'ingest'
    AND blob2 IN ('turnstile_pass', 'turnstile_fail')
    AND timestamp > NOW() - INTERVAL '24' HOUR
GROUP BY blob2
```

## Acceptance Criteria

- [ ] `turnstile_pass` events appear in Analytics Engine after valid token verification
- [ ] `turnstile_fail` events appear with error details after invalid token
- [ ] No double-counting in daily aggregation
- [ ] Existing telemetry pipeline unaffected
