# Spec: Widget Turnstile Integration

## Affected Files

- `rpr-reports-embed.js`

## Requirements

### R1: Version Bump

Update version from `1.6.0` to `1.7.0` in:
- The file header comment
- The `_meta.widget_version` value in the submit handler
- The beacon `version` field in `init()`

Add changelog entry:

```
v1.7.0: Phase 3.4 — Turnstile bot protection. Loads Cloudflare Turnstile
(invisible mode) when data-proxy is present. Execute-on-submit pattern avoids
token expiry. Graceful degradation if Turnstile script is blocked.
```

### R2: Turnstile Site Key

Hardcode the Turnstile site key as a constant near the top of the IIFE:

```javascript
var TURNSTILE_SITE_KEY = '1x00000000000000000000BB'; // Test key — replace before production
```

### R3: Script Loading

In `init()`, after the existing beacon code, if `CFG.proxy` is truthy:

1. Create a hidden container div for Turnstile (required even in invisible mode)
2. Load the Turnstile API script: `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=<callback>`
3. Use a namespaced global callback (e.g., `_rprTurnstileReady`) to avoid collisions
4. Wrap everything in `try/catch` — script loading failure must never break the widget

### R4: Turnstile Render

In the onload callback:

```javascript
turnstile.render(container, {
    sitekey: TURNSTILE_SITE_KEY,
    size: 'compact',
    execution: 'execute',
    appearance: 'interaction-only',
    callback: function(token) { /* store token */ },
    'error-callback': function() { /* mark as unavailable */ },
    'expired-callback': function() { /* reset */ },
});
```

Store the widget ID and a flag indicating Turnstile is ready.

### R5: Execute-on-Submit

In the submit handler (`btn.addEventListener('click', ...)`), after honeypot check and before `collectPayload`:

1. If Turnstile is ready, call `turnstile.execute(widgetId)`
2. Wait for the callback to fire with a token (use a Promise wrapper)
3. Set a 5-second timeout — if Turnstile doesn't respond, proceed without a token
4. Store the token for inclusion in the payload

### R6: Token in Payload

In the proxy mode branch of the submit handler, add `cf_turnstile_response` to the POST body:

```javascript
webhookPayload.cf_turnstile_response = turnstileToken || undefined;
```

The field is only added when a token exists. Omitting it for non-proxy or degraded scenarios ensures backward compatibility.

### R7: Cleanup

After successful or failed submission, call `turnstile.reset(widgetId)` to prepare for potential resubmission (e.g., after a network error).

## Acceptance Criteria

- [ ] Turnstile script loads when `data-proxy` is present
- [ ] Turnstile does NOT load when only `data-webhook` is used
- [ ] No visible UI change (invisible mode)
- [ ] Token is included in POST body as `cf_turnstile_response`
- [ ] Form submits successfully even if Turnstile script fails to load
- [ ] Form submits successfully even if Turnstile challenge times out
- [ ] `turnstile.reset()` called after submission
- [ ] Widget version is `1.7.0` in all locations
