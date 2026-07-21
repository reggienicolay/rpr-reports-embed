# Spec: Analytics Engine Binding and Telemetry Module

**Task:** 4.1
**Capability:** analytics-engine-binding

---

## Requirements

1. Add an Analytics Engine dataset binding named `ANALYTICS` with dataset `rpr_lead_events` to `worker/wrangler.toml`.
2. Add `ANALYTICS: AnalyticsEngineDataset` to the `Env` interface in `worker/src/types.ts`.
3. Create `worker/src/services/telemetry.ts` with three exported functions:
   - `trackIngest(env, data)` — writes ingest event data points
   - `trackDelivery(env, data)` — writes delivery event data points with latency
   - `trackWidgetLoad(env, data)` — writes widget load event data points
4. All `writeDataPoint` calls must be fire-and-forget (no `await`). They must not add latency.
5. Export `detectDestination()` from `worker/src/delivery/formatters.ts` for reuse by the ingest handler.

## Event Schema

### Ingest events
| Field | Position | Value |
|-------|----------|-------|
| blob1 | event_type | `"ingest"` |
| blob2 | status | `"queued"` / `"duplicate"` / `"rate_limited"` / `"error"` |
| blob3 | agent_token | e.g. `"agt_9PtcS5RFWlM7OyZu"` |
| blob4 | destination_type | detected from webhook URL |
| blob5 | widget_version | from `_meta.widget_version` or `"unknown"` |
| blob6 | error_detail | error message on failure, empty otherwise |
| double1 | count | `1` |
| index1 | agent_token | sampling key |

### Delivery events
| Field | Position | Value |
|-------|----------|-------|
| blob1 | event_type | `"delivery"` |
| blob2 | status | `"success"` / `"retry"` / `"permanent_fail"` |
| blob3 | agent_token | e.g. `"agt_9PtcS5RFWlM7OyZu"` |
| blob4 | destination_type | detected from webhook URL |
| blob5 | http_status | e.g. `"200"`, `"timeout"` |
| blob6 | error_detail | error message on failure, empty otherwise |
| double1 | count | `1` |
| double2 | latency_ms | fetch duration in ms |
| double3 | attempt | queue retry count |
| index1 | agent_token | sampling key |

### Widget load events
| Field | Position | Value |
|-------|----------|-------|
| blob1 | event_type | `"widget_load"` |
| blob2 | display_mode | `"inline"` / `"floating"` / `"modal"` |
| blob3 | form_mode | `"full"` / `"minimal"` |
| blob4 | widget_version | e.g. `"1.6.0"` |
| blob5 | delivery_mode | `"proxy"` / `"webhook"` / `"none"` |
| blob6 | page_hostname | e.g. `"www.sarahjohnson.com"` |
| blob7 | page_path | e.g. `"/market-reports"` |
| blob8 | agent_token | from proxy URL |
| double1 | count | `1` |
| index1 | agent_token | sampling key |

## Acceptance Criteria

- [ ] `wrangler.toml` includes the `[[analytics_engine_datasets]]` block
- [ ] `Env` interface includes `ANALYTICS: AnalyticsEngineDataset`
- [ ] `telemetry.ts` exports `trackIngest`, `trackDelivery`, `trackWidgetLoad`
- [ ] `detectDestination` is exported from `formatters.ts`
- [ ] Worker compiles and deploys without errors
- [ ] Existing lead delivery is unaffected
