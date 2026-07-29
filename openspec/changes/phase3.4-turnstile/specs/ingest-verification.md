# Spec: Ingest Pipeline — Turnstile Verification

## Affected Files

- `worker/src/routes/ingest.ts`

## Requirements

### R1: Import

Import `verifyTurnstile` from `../services/turnstile`.

### R2: Verification Position

Insert Turnstile verification **after** the contact field check (line ~56 in current code) and **before** the rate limit check (line ~58). This ensures:

- The JSON body has been parsed (we need the token)
- Basic validation has passed (no point verifying bots with invalid payloads)
- Rate limit quota is not spent on bot requests

### R3: Token Extraction

Extract the token from `payload.cf_turnstile_response`. If the field is absent or empty, skip verification entirely (backward compatibility with older widgets and direct API users).

### R4: Verification Logic

```
if token is present:
    result = await verifyTurnstile(env.TURNSTILE_SECRET_KEY, token, clientIp)
    if result.success:
        trackIngest(env, { status: 'turnstile_pass', ... })
    else:
        trackIngest(env, { status: 'turnstile_fail', ..., error: result.error })
        return 403 "Bot detected"
else:
    trackIngest status is not affected (existing flow continues)
```

### R5: Telemetry

Track three new status values via `trackIngest`:

| Status | When | Notes |
|--------|------|-------|
| `turnstile_pass` | Token present and valid | Logged but does **not** short-circuit — flow continues to rate limit, dedup, enqueue |
| `turnstile_fail` | Token present but invalid | Request rejected with 403 |
| `turnstile_skip` | No token in payload | Not tracked as a separate event — existing flow runs normally |

Note: `turnstile_pass` is a supplementary telemetry event, not a terminal status. The request continues through the pipeline and ultimately gets a final status (`queued`, `duplicate`, `rate_limited`, etc.).

### R6: Error Response

On Turnstile failure, return:

```json
{
    "status": "error",
    "error": "Bot detected"
}
```

HTTP 403, with standard CORS headers.

## Acceptance Criteria

- [ ] Request with valid token passes through to enqueue
- [ ] Request with invalid token returns 403
- [ ] Request without token proceeds normally (backward compatible)
- [ ] Telemetry records `turnstile_pass` for valid tokens
- [ ] Telemetry records `turnstile_fail` for invalid tokens
- [ ] CORS headers present on 403 response
