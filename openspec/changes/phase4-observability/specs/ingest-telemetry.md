# Spec: Ingest Handler Telemetry

**Task:** 4.2
**Capability:** ingest-telemetry

---

## Requirements

1. Import `trackIngest` from `../services/telemetry` and `detectDestination` from `../delivery/formatters`.
2. Add `trackIngest()` calls at every exit point in `handleIngest()`:
   - After successful queue (status: `"queued"`)
   - After duplicate detection (status: `"duplicate"`)
   - After rate limit exceeded (status: `"rate_limited"`)
   - After validation errors (status: `"error"`, with error detail)
   - After agent not found (status: `"error"`, error: `"not_found"`)
3. Each `trackIngest()` call must be wrapped in `try/catch` — telemetry errors must never affect lead processing.
4. The `destinationType` is detected from the agent's `webhook_url` using `detectDestination()`. For errors before agent lookup (invalid token, bad content-type), use `"unknown"`.
5. The `widgetVersion` is extracted from `payload._meta?.widget_version` when available.
6. Pass `env` to `handleIngest()` — currently it only receives `request, env, agentToken, clientIp`.

## Acceptance Criteria

- [ ] Every return path in `handleIngest()` has a corresponding `trackIngest()` call
- [ ] Telemetry calls are wrapped in try/catch
- [ ] Lead processing continues normally if telemetry fails
- [ ] Existing response status codes and bodies are unchanged
