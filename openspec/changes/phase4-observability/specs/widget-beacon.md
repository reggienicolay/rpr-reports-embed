# Spec: Widget Load Beacon

**Task:** 4.6
**Capability:** widget-beacon

---

## Requirements

1. At the end of the `init()` function in `rpr-reports-embed.js`, add a `sendBeacon` call.
2. Only fire when `CFG.proxy` is set (the proxy base URL is needed as the beacon endpoint).
3. Only fire when `navigator.sendBeacon` is available (feature detection).
4. Extract the proxy base URL by stripping the token path: `CFG.proxy.replace(/\/[^/]+$/, '')`.
5. Extract the agent token from the proxy URL: `CFG.proxy.match(/\/([a-zA-Z0-9_]+)$/)`.
6. Send a JSON payload to `{proxyBase}/api/events` with:
   - `event: "widget_load"`
   - `displayMode: CFG.displayMode`
   - `formMode: CFG.formMode`
   - `version: "1.6.0"`
   - `deliveryMode: "proxy"`
   - `pageHostname: location.hostname`
   - `pagePath: location.pathname`
   - `agentToken: {extracted token or "unknown"}`
7. Wrap the entire block in `try/catch` — telemetry must never break the widget.
8. Bump widget version from 1.5.1 to 1.6.0 in the header and changelog.

## Acceptance Criteria

- [ ] Beacon fires on widget init when `data-proxy` is present
- [ ] Beacon does NOT fire when only `data-webhook` is used
- [ ] Beacon payload includes page hostname and path
- [ ] Beacon payload includes agent token extracted from proxy URL
- [ ] Widget functions normally if sendBeacon is unavailable
- [ ] Widget functions normally if beacon fails
- [ ] Widget version is 1.6.0
