# Spec: Environment & Secrets Setup

## Affected Files

- `worker/wrangler.toml`
- `worker/src/types.ts`
- `worker/.dev.vars`

## Requirements

### R1: Wrangler Variable

Add `TURNSTILE_SITE_KEY` to `[vars]` in `wrangler.toml`. This is a **public** value (embedded in HTML by design). Use the Cloudflare test key for development:

```toml
[vars]
TURNSTILE_SITE_KEY = "1x00000000000000000000BB"
```

The test key `1x00000000000000000000BB` is Cloudflare's always-pass invisible test key. Replace with the real production key before deploy.

### R2: Wrangler Secret

`TURNSTILE_SECRET_KEY` is set via `wrangler secret put TURNSTILE_SECRET_KEY`. It must **never** appear in `wrangler.toml` or source code.

For local development, add to `worker/.dev.vars`:

```
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

The test secret `1x0000000000000000000000000000000AA` always passes validation.

### R3: Env Interface

Add `TURNSTILE_SECRET_KEY` to the `Env` interface in `worker/src/types.ts`:

```typescript
export interface Env {
    // ... existing fields ...
    TURNSTILE_SECRET_KEY: string;
    TURNSTILE_SITE_KEY: string;
}
```

### R4: LeadPayload Type

Add optional `cf_turnstile_response` field to `LeadPayload`:

```typescript
export interface LeadPayload {
    // ... existing fields ...
    cf_turnstile_response?: string;
}
```

## Acceptance Criteria

- [ ] `wrangler dev` starts without type errors
- [ ] `env.TURNSTILE_SECRET_KEY` is accessible in route handlers
- [ ] `env.TURNSTILE_SITE_KEY` is accessible in route handlers
- [ ] `.dev.vars` contains test keys and is in `.gitignore`
