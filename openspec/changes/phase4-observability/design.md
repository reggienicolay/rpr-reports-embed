# Design: Phase 4.3 — Observability and Telemetry

**Change:** phase4-observability
**Status:** In Progress

---

## Approach 1: Cloudflare Analytics Engine + D1 Aggregation (Recommended)

**Description:** Use Cloudflare's native Analytics Engine for real-time, high-volume telemetry (fire-and-forget writes, 90-day rolling retention), combined with D1 tables for permanent per-agent summaries and deploy site tracking. A nightly cron aggregates AE data into D1 before it expires.

**Flow:**

```
Widget init → sendBeacon to /api/events
  → Worker writes to Analytics Engine (real-time)
  → Worker UPSERTs into D1 deploy_sites (permanent)

Lead ingest → trackIngest to Analytics Engine
Lead delivery → trackDelivery to Analytics Engine (with latency)

Cron (2 AM UTC) → Query AE SQL API → UPSERT D1 daily_stats
Grafana → Query AE SQL API for dashboards and alerts
```

**Pros:**
- Zero latency impact on lead delivery (writeDataPoint is fire-and-forget)
- Analytics Engine is purpose-built for this use case (25M free events/month)
- D1 provides unlimited retention for trend analysis
- Grafana Cloud free tier handles dashboards and alerts
- No new infrastructure beyond what Cloudflare already provides

**Cons:**
- Analytics Engine has 90-day retention (mitigated by daily D1 aggregation)
- Cron needs Cloudflare API token to query AE (stored as Worker secret)
- Grafana setup is manual (not automatable via code)

**Complexity:** Medium
**New files:** 3
**Modified files:** 8

---

## Approach 2: D1-Only Event Log

**Description:** Write every event directly to a D1 table. No Analytics Engine.

**Pros:**
- Simpler — single data store
- Unlimited retention
- No cron needed

**Cons:**
- D1 has 50ms write latency — adds delay to every ingest/delivery
- D1 free tier: 5M rows/month read, 100K writes/day — can't handle high-volume widgets
- No built-in time-series query optimization
- Needs manual index tuning for dashboard queries

**Complexity:** Low
**Not recommended** — D1 is not designed for high-volume event streams.

---

## Recommendation

**Approach 1 (Analytics Engine + D1)** because:

1. Zero latency impact on the delivery hot path
2. Analytics Engine is purpose-built for exactly this use case
3. D1 provides permanent storage for the data that matters (daily summaries, deploy sites)
4. Entire solution fits within Cloudflare free tier
5. Clean separation: AE for real-time, D1 for permanent

---

## Key Design Decisions

### D1: Event Schema Layout

Analytics Engine uses ordered arrays (`blobs[]`, `doubles[]`, `indexes[]`). All events share a consistent layout documented in the telemetry helper module:

- `blobs[0]` (blob1): Always the event type (`"ingest"`, `"delivery"`, `"widget_load"`)
- `blobs[1]` (blob2): Status or sub-type
- `indexes[0]` (index1): Always `agent_token` — the sampling key that ensures per-agent query accuracy

This convention makes cross-event queries simple: `WHERE blob1 = 'ingest'` always gets ingest events.

### D2: Fire-and-Forget Telemetry

All `writeDataPoint` calls are synchronous (no `await`). They cannot fail the request and cannot add latency. If Analytics Engine is down, the data point is silently dropped — lead delivery continues normally.

Each telemetry call is wrapped in `try/catch` so even an unexpected error in the telemetry code cannot break the delivery pipeline.

### D3: Deploy Sites as D1 Table (Not Just Analytics Engine)

Deploy sites are stored in D1 `deploy_sites` (permanent) in addition to Analytics Engine (90-day). This is because:
- Deploy site data is relational (agent_token FK to agent_configs)
- We need "all sites for agent X" queries, which are awkward in AE
- Sites that stop sending beacons should remain visible with their `last_seen_at`
- `load_count` provides lifetime totals that survive AE's 90-day window

### D4: Daily Cron Aggregation Pattern

The cron runs at 2 AM UTC (after most US business hours). It:
1. Queries AE SQL API for yesterday's data, grouped by agent_token + event_type + status
2. Aggregates into per-agent daily totals
3. UPSERTs into D1 `daily_stats` (idempotent — safe to re-run)

The cron needs `CF_API_TOKEN` and `CF_ACCOUNT_ID` as Worker Secrets to authenticate against the Analytics Engine SQL API.

### D5: Widget Beacon Design

- Only fires when `data-proxy` is present (non-proxy users have no endpoint to beacon to)
- Uses `navigator.sendBeacon` (non-blocking, survives page unload)
- Sends page hostname + path + agent token — no cookies, no fingerprinting
- Wrapped in `try/catch` — telemetry must never break the widget
- Payload includes display mode, form mode, widget version, delivery mode

### D6: Beacon Endpoint CORS

The `POST /api/events` endpoint accepts `sendBeacon` requests which use `Content-Type: text/plain;charset=UTF-8` by default. The endpoint must:
- Accept both `application/json` and `text/plain` content types
- Return 204 (no body) to minimize bandwidth
- Include CORS headers for cross-origin beacon requests
