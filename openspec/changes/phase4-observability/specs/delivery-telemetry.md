# Spec: Delivery Handler Telemetry

**Task:** 4.3
**Capability:** delivery-telemetry

---

## Requirements

1. Import `trackDelivery` from `../services/telemetry` and `detectDestination` from `./formatters`.
2. Add `Date.now()` timing around the `fetch()` call to measure delivery latency.
3. Add `trackDelivery()` calls at every delivery outcome:
   - After successful delivery (2xx): status `"success"`, httpStatus from response
   - After retry decision (5xx/429/408): status `"retry"`, httpStatus from response
   - After permanent failure (4xx) / DLQ: status `"permanent_fail"`, httpStatus from response
   - After timeout (AbortError): status `"retry"`, httpStatus `"timeout"`, latencyMs `30000`
   - After network error (non-timeout): status `"retry"`, httpStatus `"network_error"`
4. Each `trackDelivery()` call must include:
   - `agentToken` from the queue message
   - `destinationType` detected from `agent.webhook_url`
   - `latencyMs` from timing
   - `attempt` from `msg.attempts + 1`
5. Telemetry calls wrapped in `try/catch` — must never affect delivery or DLQ behavior.

## Acceptance Criteria

- [ ] Every delivery outcome has a corresponding `trackDelivery()` call
- [ ] Latency is measured from before fetch to after response
- [ ] Attempt count reflects queue retry state
- [ ] Existing ack/retry/DLQ behavior is unchanged
- [ ] Telemetry errors do not prevent delivery
