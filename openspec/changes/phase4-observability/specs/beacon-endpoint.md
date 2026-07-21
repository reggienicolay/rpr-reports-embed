# Spec: Beacon Endpoint (POST /api/events)

**Task:** 4.5
**Capability:** beacon-endpoint

---

## Requirements

1. Create `worker/src/routes/events.ts` with an exported `handleEvents(request, env)` function.
2. The endpoint accepts POST requests at `/api/events`.
3. Parse the request body as JSON. Accept both `application/json` and `text/plain` content types (sendBeacon uses `text/plain` by default when sending a string body).
4. Extract from body:
   - `event` — event type (e.g. `"widget_load"`)
   - `displayMode`, `formMode`, `version`, `deliveryMode` — widget config
   - `pageHostname`, `pagePath` — page URL components
   - `agentToken` — from proxy URL
5. Call `trackWidgetLoad(env, ...)` with extracted data (fire-and-forget to Analytics Engine).
6. If `agentToken !== 'unknown'` and `pageHostname !== 'unknown'`, UPSERT into D1 `deploy_sites`:
   ```sql
   INSERT INTO deploy_sites (agent_token, hostname, path, widget_version, last_seen_at)
   VALUES (?, ?, ?, ?, datetime('now'))
   ON CONFLICT(agent_token, hostname, path) DO UPDATE SET
     widget_version = excluded.widget_version,
     last_seen_at = datetime('now'),
     load_count = load_count + 1
   ```
7. Return `204 No Content` with CORS headers.
8. Add the `/api/events` route to `worker/src/index.ts`.
9. The endpoint must handle errors gracefully — if D1 UPSERT fails, still return 204.

## Acceptance Criteria

- [ ] `POST /api/events` returns 204
- [ ] Widget load data point written to Analytics Engine
- [ ] deploy_sites UPSERT creates new row on first beacon
- [ ] deploy_sites UPSERT increments load_count on subsequent beacons
- [ ] CORS headers present on response
- [ ] Invalid/missing body fields default to `"unknown"`
- [ ] Endpoint handles errors gracefully (never returns 5xx)
