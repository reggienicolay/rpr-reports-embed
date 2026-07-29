# Spec: Turnstile Verification Service

## Affected Files

- `worker/src/services/turnstile.ts` (new)

## Requirements

### R1: verifyTurnstile Function

Create `worker/src/services/turnstile.ts` exporting a single function:

```typescript
export async function verifyTurnstile(
    secretKey: string,
    token: string,
    remoteIp: string,
): Promise<TurnstileResult>
```

### R2: TurnstileResult Type

```typescript
export interface TurnstileResult {
    success: boolean;
    error?: string;
}
```

### R3: Siteverify Call

POST to `https://challenges.cloudflare.com/turnstile/v0/siteverify` with JSON body:

```json
{
    "secret": "<secretKey>",
    "response": "<token>",
    "remoteip": "<remoteIp>"
}
```

### R4: Timeout

Wrap the fetch in a 10-second `AbortController` timeout. On timeout, return `{ success: true }` (fail-open — never block a lead due to Cloudflare API issues).

### R5: Error Handling

- Network error → return `{ success: true }` (fail-open)
- JSON parse error → return `{ success: true }` (fail-open)
- Siteverify `success: false` → return `{ success: false, error: errorCodes.join(',') }`
- Siteverify `success: true` → return `{ success: true }`

### R6: No Hostname Enforcement

Do **not** check `outcome.hostname` against expected domains. The shared key model serves many domains, and free-tier hostname restrictions are advisory.

## Acceptance Criteria

- [ ] Valid token returns `{ success: true }`
- [ ] Invalid token returns `{ success: false, error: "..." }`
- [ ] Network failure returns `{ success: true }` (fail-open)
- [ ] Timeout after 10s returns `{ success: true }` (fail-open)
- [ ] Function never throws — all errors are caught
