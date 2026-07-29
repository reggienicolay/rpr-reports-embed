const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const VERIFY_TIMEOUT_MS = 10_000;

export interface TurnstileResult {
	success: boolean;
	error?: string;
}

export async function verifyTurnstile(
	secretKey: string,
	token: string,
	remoteIp: string,
): Promise<TurnstileResult> {
	try {
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);

		const res = await fetch(SITEVERIFY_URL, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				secret: secretKey,
				response: token,
				remoteip: remoteIp,
			}),
			signal: controller.signal,
		});

		clearTimeout(timeout);

		const outcome = await res.json<{
			success: boolean;
			'error-codes'?: string[];
		}>();

		if (!outcome.success) {
			const codes = outcome['error-codes'] || ['unknown'];
			return { success: false, error: codes.join(',') };
		}

		return { success: true };
	} catch (_) {
		return { success: true };
	}
}
