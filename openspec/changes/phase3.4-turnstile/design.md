# Phase 3.4: Turnstile Bot Protection — Design

## Approach Comparison

### Approach 1: Shared RPR Key + Invisible Mode (Chosen)

A single Turnstile widget owned by RPR protects all proxy-enabled forms. The site key is a public Worker variable, the secret key is a Wrangler secret. The widget loads Turnstile invisibly and executes on submit.

**Pros:**
- Zero agent config — works automatically for every proxy user
- Single point of management (one widget in Cloudflare dashboard)
- Invisible mode = zero UX friction
- Free tier covers unlimited verifications

**Cons:**
- All agents share one widget's analytics in the Turnstile dashboard
- Hostname list in Turnstile widget must cover all deployment domains (or use wildcard on Enterprise)
- Cannot customize challenge behavior per agent

### Approach 2: Per-Agent Key (Rejected)

Each agent creates their own Turnstile widget and stores the site key in D1 via the config API.

**Pros:**
- Per-agent Turnstile analytics
- Each agent controls their own hostname allowlist
- Future-proof for enterprise agents wanting custom policies

**Cons:**
- Significant friction — agents must understand Turnstile, create a widget, paste a key
- Breaks the "transparent" goal of Phase 3 (no agent-side config)
- Most agents won't bother, leaving them unprotected
- Worker needs per-agent secret keys (complex key management)

### Decision

**Approach 1** aligns with the transparent proxy philosophy. The existing `turnstile_sitekey` column in D1 is preserved as a future per-agent override path.

---

## Key Design Decisions

### D1: Execute-on-Submit Pattern

The widget renders Turnstile with `execution: "execute"` so the challenge doesn't run until the user clicks Submit. This avoids the 5-minute token expiry that would occur if the challenge ran on page load (users often spend minutes filling forms).

**Flow:**
1. `init()` — load Turnstile script with `?render=explicit`
2. Script loaded callback — `turnstile.render()` with `execution: "execute"`
3. User clicks Submit — `turnstile.execute()`, wait for callback with token
4. Include token in POST body as `cf_turnstile_response`

### D2: Graceful Degradation

If the Turnstile script fails to load (ad blockers, network issues, script CDN down):
- Widget submits the form **without** `cf_turnstile_response`
- Worker sees no token → skips verification → processes normally
- A lead from a real user is never silently lost

This is acceptable because:
- Turnstile is a **defense-in-depth** layer, not the only defense
- Rate limiting and honeypot still apply
- The alternative (blocking submission) would lose real leads

### D3: Verification Position in Ingest Pipeline

Turnstile verification happens **after JSON parsing** (need the token from the body) and **before rate limiting** (don't waste rate-limit quota on bots):

```
Parse JSON → Extract token → Turnstile verify → Rate limit → Dedup → Enqueue
```

### D4: Token Field Name

The payload field is `cf_turnstile_response` (underscore, not hyphen) to match JSON conventions. The standard HTML form field is `cf-turnstile-response` (hyphen) but since the widget sends JSON, we use the underscore variant.

### D5: Siteverify Call — Fire-and-Wait

Unlike telemetry (fire-and-forget), Siteverify is **awaited** because the response determines whether to reject the request. A 10-second timeout prevents hanging on Cloudflare API issues — on timeout, the request is allowed through (fail-open, consistent with D2's philosophy).

### D6: Site Key Distribution

The Turnstile site key is public by design (it's embedded in HTML). Options:

- **Hardcoded in widget** — simplest, but requires widget redeploy to rotate
- **Worker var in wrangler.toml** — public, easy to update
- **Served via API** — widget fetches key from Worker on init

**Decision:** Hardcode in the widget for v1.7.0. The key rarely changes, and adding an API round-trip would add latency to every page load. If rotation becomes needed, the `/api/config` endpoint can serve it in a future version.

### D7: Hostname Management

Cloudflare's free tier allows up to 10 hostnames per Turnstile widget. Since RPR widgets are deployed across many agent domains, this is a constraint.

**Mitigation:** During Turnstile widget creation, the hostname list should include the most common deployment domains. Turnstile on the free tier does **not** enforce hostname restrictions on the client side (the widget still works), but Siteverify returns the hostname for server-side validation. We will **not** enforce hostname matching server-side initially — this allows any domain to use the widget.

---

## File Impact Summary

| File | Action | Description |
|------|--------|-------------|
| `worker/wrangler.toml` | Modify | Add `TURNSTILE_SITE_KEY` var |
| `worker/src/types.ts` | Modify | Add `TURNSTILE_SECRET_KEY` to Env, `cf_turnstile_response` to LeadPayload |
| `worker/src/services/turnstile.ts` | Create | `verifyTurnstile()` function |
| `worker/src/routes/ingest.ts` | Modify | Wire verification between JSON parse and rate limit |
| `worker/src/services/telemetry.ts` | No change | Existing `trackIngest` handles new status values |
| `rpr-reports-embed.js` | Modify | Load Turnstile, execute-on-submit, include token, bump to v1.7.0 |
| `worker/.dev.vars` | Modify | Add test keys for local development |
