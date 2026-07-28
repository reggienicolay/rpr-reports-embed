# Phase 4.3: Observability and Telemetry

**Change:** phase4-observability
**Classification:** Complex
**Phase:** Phase 4.3 of RPR Widget Improvement Plan
**Traces to:** PRD §14 Phase 4, infra.md §5 (Monitoring Gap)

---

## Why

Phases 1–3 built a production-ready lead proxy with queuing, retry, dedup, rate limiting, server-side formatters, and transparent agent onboarding. But there is **zero visibility** into what happens after deployment:

1. **No delivery metrics.** We cannot answer "how many leads were delivered today?" or "what percentage failed?" The only signal is agent complaints.
2. **No failure detection.** Expired Slack webhooks, broken Discord URLs, and misconfigured endpoints silently fail. The DLQ captures them, but nobody monitors it.
3. **No widget deployment tracking.** We don't know how many agents have deployed the widget, on which pages, or whether those deploys are still active.
4. **No latency visibility.** If a destination becomes slow (e.g., Pushover under load), we have no way to detect it before it causes queue backlogs.

At 50+ agents, operating blind is unsustainable. Every SaaS competitor has basic observability from day one.

---

## What

Two-layer telemetry architecture that adds full observability with zero impact on lead delivery performance:

- **Layer 1 — Cloudflare Analytics Engine (real-time, 90-day rolling):** Fire-and-forget `writeDataPoint` calls from the Worker on every ingest, delivery, and widget load event. Zero latency impact. Queryable via SQL API. Powers Grafana dashboards.
- **Layer 2 — D1 daily summary tables (permanent):** A daily cron Worker queries Analytics Engine, aggregates per-agent totals, and UPSERTs into D1 `daily_stats`. A `deploy_sites` table permanently tracks every URL where a widget is installed.

---

## Capabilities

### New Capabilities

- `analytics-engine-binding`: Analytics Engine dataset `rpr_lead_events` bound to the Worker, with a typed telemetry helper module (`trackIngest`, `trackDelivery`, `trackWidgetLoad`).
- `ingest-telemetry`: Every ingest exit point (queued, duplicate, rate-limited, error) writes a data point to Analytics Engine.
- `delivery-telemetry`: Every delivery outcome (success, retry, permanent fail, timeout) writes a data point with latency timing and attempt count.
- `widget-beacon`: Widget fires `navigator.sendBeacon` on init with page URL, agent token, display/form mode, and widget version.
- `beacon-endpoint`: `POST /api/events` endpoint receives widget load beacons, writes to Analytics Engine and UPSERTs into D1 `deploy_sites`.
- `deploy-sites-table`: D1 table permanently tracking every agent + hostname + path where the widget is installed, with load counts and last-seen timestamps.
- `daily-stats-table`: D1 table with one row per agent per day, aggregated from Analytics Engine by a nightly cron.
- `cron-aggregation`: Scheduled Worker trigger (daily 2 AM UTC) queries Analytics Engine SQL API and UPSERTs into D1 `daily_stats`.

### Modified Capabilities

- `worker-delivery` (Phase 2): Adds latency timing around `fetch()` and telemetry calls. No change to delivery logic.
- `worker-ingest` (Phase 2): Adds telemetry calls at each exit point. No change to ingest logic.
- `worker-formatters` (Phase 3): Exports `detectDestination()` for reuse by telemetry module.

### Unchanged Capabilities

- `admin-config-api`, `generator-auto-register`, `generator-transparent-proxy`: No changes.
- `rate-limiter`, `idempotency`, `payload-signing`: No changes to the ingest pipeline.
- All destination formatters (Slack, Discord, ntfy, SimplePush, Pushover): Unchanged.

---

## Impact

- **New files:** `worker/src/services/telemetry.ts`, `worker/src/services/daily-aggregation.ts`, `worker/src/routes/events.ts`
- **Modified files:** `worker/wrangler.toml` (AE binding + cron), `worker/src/types.ts` (Env), `worker/src/index.ts` (route + scheduled handler), `worker/src/routes/ingest.ts` (telemetry calls), `worker/src/delivery/handler.ts` (latency + telemetry), `worker/src/delivery/formatters.ts` (export detectDestination), `worker/src/schema.sql` (new tables), `rpr-reports-embed.js` (sendBeacon)
- **New infrastructure:** Analytics Engine dataset (auto-created on first write), Wrangler Secrets `CF_API_TOKEN` + `CF_ACCOUNT_ID` (for cron AE queries), cron trigger
- **No breaking changes:** All telemetry is fire-and-forget. If Analytics Engine is unavailable, leads still deliver normally.
- **Cost:** All within Cloudflare free tier (25M AE events/month, D1 free tier, 1 cron/day)
- **Version:** Widget bumps from 1.5.1 -> 1.6.0 (new feature, backward compatible = MINOR)
