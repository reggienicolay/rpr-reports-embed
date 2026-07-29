# Phase 3.4: Turnstile Bot Protection — Proposal

## Problem

The RPR lead proxy currently relies on two defenses against automated abuse:

1. **Client-side honeypot** — a hidden input field in the widget that bots naively fill, causing the submit to silently bail. Easily bypassed by any bot that reads the DOM or uses a headless browser.
2. **Per-IP rate limiting** — Cloudflare Worker Durable Object that caps requests per IP per minute. Effective against naive floods but easily circumvented by rotating IPs (proxies, botnets).

Neither defense verifies that a **real browser with a real human** is submitting the form. A sophisticated bot can POST directly to `/{agentToken}` with a valid JSON payload and bypass both checks entirely. This results in:

- **Fake leads** polluting agent inboxes and CRMs
- **Wasted delivery quota** (queue messages, webhook calls, telemetry events)
- **Eroded trust** in the RPR platform's lead quality

## Proposed Solution

Add **Cloudflare Turnstile** (invisible mode) as a third defense layer. Turnstile runs a browser-based challenge silently in the background and produces a cryptographic token that the server verifies with Cloudflare's Siteverify API. Bots that POST directly without a valid token are rejected with HTTP 403.

### Key Properties

- **Zero UX friction** — invisible mode, no checkbox, no image puzzles
- **Zero agent config** — shared RPR-owned Turnstile widget; agents don't need to create or manage keys
- **Free, unlimited** — Cloudflare's free tier has no cap on verifications
- **Graceful degradation** — if the Turnstile script fails to load (ad blocker, network), the form still submits without a token; the Worker allows tokenless requests for backward compatibility
- **Execute-on-submit** — token is generated at submit time, not on page load, avoiding the 5-minute expiry window

## Capabilities

| ID | Capability | Description |
|----|-----------|-------------|
| C1 | Widget Turnstile loading | Widget dynamically loads the Turnstile API script when `data-proxy` is present |
| C2 | Execute-on-submit | Widget triggers Turnstile challenge on form submit and waits for token |
| C3 | Token delivery | Widget includes `cf_turnstile_response` in the JSON payload to the Worker |
| C4 | Server-side verification | Worker calls Cloudflare Siteverify API to validate the token |
| C5 | Graceful skip | Worker allows requests without a token (backward compatibility) |
| C6 | Bot rejection | Worker returns 403 when a token is present but invalid |
| C7 | Telemetry tracking | Ingest telemetry records `turnstile_pass`, `turnstile_fail`, `turnstile_skip` |

## Constraints

- Widget must remain zero-dependency (vanilla JS, no framework)
- Widget must not break if Turnstile script is blocked by ad blockers
- Existing `data-webhook` (direct delivery) embeds are unaffected — Turnstile only activates with `data-proxy`
- Older widget versions (pre-1.7.0) that don't send a token must continue working
- The Turnstile secret key must never appear in client-side code
- Siteverify call adds ~50-100ms latency to ingest — acceptable given the security benefit

## Out of Scope

- Per-agent Turnstile keys (future enhancement using existing `turnstile_sitekey` D1 column)
- Turnstile for `data-webhook` direct delivery (no server to verify)
- Mandatory token enforcement (would break backward compatibility)
- Turnstile analytics dashboard (covered by existing telemetry pipeline)
