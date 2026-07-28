# Spec: Daily Cron Aggregation

**Task:** 4.7
**Capability:** cron-aggregation

---

## Requirements

1. Add a cron trigger to `worker/wrangler.toml`: `crons = ["0 2 * * *"]` (daily 2 AM UTC).
2. Add `CF_API_TOKEN: string` and `CF_ACCOUNT_ID: string` to the `Env` interface (set as Worker Secrets via `wrangler secret put`).
3. Create `worker/src/services/daily-aggregation.ts` with an exported `aggregateDailyStats(env)` function.
4. Add a `scheduled()` handler to `worker/src/index.ts` that calls `aggregateDailyStats(env)`.
5. The aggregation function must:
   a. Calculate yesterday's date (UTC) in `YYYY-MM-DD` format.
   b. Query Analytics Engine SQL API for yesterday's data, grouped by `agent_token`, `event_type`, `status`, and `destination_type`.
   c. Parse the API response and group results by agent_token.
   d. For each agent, compute:
      - `leads_queued`: count where event_type=ingest AND status=queued
      - `leads_delivered`: count where event_type=delivery AND status=success
      - `leads_failed`: count where event_type=delivery AND status=permanent_fail
      - `leads_duplicated`: count where event_type=ingest AND status=duplicate
      - `leads_rate_limited`: count where event_type=ingest AND status=rate_limited
      - `avg_latency_ms`: average of delivery latency values
      - `widget_loads`: count where event_type=widget_load
      - `destination_type`: most common destination type
   e. UPSERT each agent's daily stats into D1 `daily_stats`.
6. The function must handle empty results (no activity yesterday) gracefully.
7. The function must log errors but not throw — a failed aggregation should not crash the Worker.

## Acceptance Criteria

- [ ] Cron trigger configured in wrangler.toml
- [ ] `CF_API_TOKEN` and `CF_ACCOUNT_ID` in Env interface
- [ ] `aggregateDailyStats` queries AE and UPSERTs into D1
- [ ] Function handles empty results without error
- [ ] Function handles AE API errors gracefully (logs and returns)
- [ ] Scheduled handler wired in index.ts
- [ ] Can be tested locally via `wrangler dev --test-scheduled`
