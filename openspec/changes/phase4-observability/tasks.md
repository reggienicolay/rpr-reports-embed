# Tasks: Phase 4.3 — Observability and Telemetry

**Change:** phase4-observability
**Status:** Implementation complete, pending production deploy

---

## Task List

### 4.1 — Analytics Engine Binding and Telemetry Module
- **Spec:** `specs/analytics-engine-binding.md`
- **Status:** Done
- **Files:**
  - `worker/wrangler.toml` — added `[[analytics_engine_datasets]]` binding + `[triggers]` cron
  - `worker/src/types.ts` — added `ANALYTICS`, `CF_API_TOKEN`, `CF_ACCOUNT_ID` to `Env`
  - `worker/src/services/telemetry.ts` — new file (trackIngest, trackDelivery, trackWidgetLoad)
  - `worker/src/delivery/formatters.ts` — exported `detectDestination()` and `Destination` type

### 4.2 — Instrument Ingest Handler
- **Spec:** `specs/ingest-telemetry.md`
- **Status:** Done
- **Files:**
  - `worker/src/routes/ingest.ts` — added trackIngest calls at every exit point (queued, duplicate, rate_limited, error variants)

### 4.3 — Instrument Delivery Handler
- **Spec:** `specs/delivery-telemetry.md`
- **Status:** Done
- **Files:**
  - `worker/src/delivery/handler.ts` — added latency timing (Date.now() before/after fetch) + trackDelivery calls at every outcome (success, retry, permanent_fail, timeout, network_error)

### 4.4 — D1 Schema: deploy_sites and daily_stats Tables
- **Spec:** `specs/d1-schema.md`
- **Status:** Done
- **Files:**
  - `worker/src/schema.sql` — added deploy_sites + daily_stats tables with indexes
- **Notes:** Local migration verified — 7 commands all successful. Tables: agent_configs, deploy_sites, daily_stats.

### 4.5 — Beacon Endpoint
- **Spec:** `specs/beacon-endpoint.md`
- **Status:** Done
- **Files:**
  - `worker/src/routes/events.ts` — new file (POST /api/events handler with AE write + D1 UPSERT)
  - `worker/src/index.ts` — added /api/events route + scheduled handler
- **Notes:** Tested with both application/json and text/plain content types. Returns 204. UPSERT increments load_count on subsequent beacons.

### 4.6 — Widget Load Beacon
- **Spec:** `specs/widget-beacon.md`
- **Status:** Done
- **Files:**
  - `rpr-reports-embed.js` — added sendBeacon on init (when data-proxy present), version bump to 1.6.0
- **Notes:** Wrapped in try/catch. Only fires when CFG.proxy is set and navigator.sendBeacon is available.

### 4.7 — Daily Cron Aggregation
- **Spec:** `specs/cron-aggregation.md`
- **Status:** Done
- **Files:**
  - `worker/src/services/daily-aggregation.ts` — new file (queries AE SQL API, UPSERTs into D1 daily_stats)
  - `worker/wrangler.toml` — added `[triggers]` cron
  - `worker/src/index.ts` — added scheduled() handler
- **Notes:** Tested locally via `--test-scheduled` + `curl /__scheduled`. Correctly attempted AE query and gracefully handled missing secrets (expected in local dev). Production requires CF_API_TOKEN and CF_ACCOUNT_ID secrets.
