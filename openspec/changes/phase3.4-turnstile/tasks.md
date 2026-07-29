# Phase 3.4: Turnstile Bot Protection — Tasks

## T1: Environment & Secrets Setup
**Spec:** [specs/env-secrets.md](specs/env-secrets.md)
**Files:** `worker/wrangler.toml`, `worker/src/types.ts`, `worker/.dev.vars`

- [ ] T1.1: Add `TURNSTILE_SITE_KEY` to `[vars]` in `wrangler.toml`
- [ ] T1.2: Add `TURNSTILE_SECRET_KEY` and `TURNSTILE_SITE_KEY` to `Env` interface
- [ ] T1.3: Add `cf_turnstile_response` to `LeadPayload` interface
- [ ] T1.4: Add test keys to `worker/.dev.vars`

## T2: Turnstile Verification Service
**Spec:** [specs/turnstile-service.md](specs/turnstile-service.md)
**Files:** `worker/src/services/turnstile.ts` (new)

- [ ] T2.1: Create `TurnstileResult` interface
- [ ] T2.2: Implement `verifyTurnstile()` with Siteverify POST
- [ ] T2.3: Add 10-second timeout with fail-open
- [ ] T2.4: Catch all errors (network, JSON parse) with fail-open

## T3: Ingest Pipeline Integration
**Spec:** [specs/ingest-verification.md](specs/ingest-verification.md)
**Files:** `worker/src/routes/ingest.ts`

- [ ] T3.1: Import `verifyTurnstile` in `ingest.ts`
- [ ] T3.2: Extract `cf_turnstile_response` from parsed payload
- [ ] T3.3: Call `verifyTurnstile` when token is present
- [ ] T3.4: Return 403 on verification failure
- [ ] T3.5: Add `trackIngest` calls for `turnstile_pass` and `turnstile_fail`
- [ ] T3.6: Skip verification when no token (backward compatible)

## T4: Widget Integration
**Spec:** [specs/widget-integration.md](specs/widget-integration.md)
**Files:** `rpr-reports-embed.js`

- [ ] T4.1: Add `TURNSTILE_SITE_KEY` constant
- [ ] T4.2: Load Turnstile API script in `init()` when proxy is present
- [ ] T4.3: Render invisible widget with `execution: "execute"`
- [ ] T4.4: Execute challenge on form submit and capture token
- [ ] T4.5: Include `cf_turnstile_response` in POST body
- [ ] T4.6: Add timeout fallback (5s) for degraded scenarios
- [ ] T4.7: Call `turnstile.reset()` after submission
- [ ] T4.8: Version bump to `1.7.0` in all locations

## T5: Telemetry
**Spec:** [specs/telemetry-events.md](specs/telemetry-events.md)
**Files:** No code changes — uses existing `trackIngest` with new status values

- [ ] T5.1: Verify `turnstile_pass` events appear in Analytics Engine
- [ ] T5.2: Verify `turnstile_fail` events include error codes
- [ ] T5.3: Verify no double-counting in daily aggregation

## T6: Local Testing
**Files:** `test.html`

- [ ] T6.1: Test with always-pass keys — form submits, token in payload, 202 response
- [ ] T6.2: Test with always-fail secret — form submits, 403 response
- [ ] T6.3: Test without token (old widget) — form submits, 202 response
- [ ] T6.4: Test with Turnstile script blocked — form submits without token, 202 response
