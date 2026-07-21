import type { Env, QueueMessage } from '../types';
import { getAgentConfig } from '../services/agent-config';
import { signPayload } from '../services/signing';
import { classifyRetry } from './retry';
import { formatForDestination, detectDestination } from './formatters';
import { trackDelivery } from '../services/telemetry';

const DELIVERY_TIMEOUT_MS = 30_000;

export async function handleDelivery(
	batch: MessageBatch<QueueMessage>,
	env: Env
): Promise<void> {
	for (const msg of batch.messages) {
		const { agentToken, payload, id, client_ip } = msg.body;

		const agent = await getAgentConfig(env.DB, agentToken);
		if (!agent || !agent.active) {
			console.error(`Delivery ${id}: agent ${agentToken} not found or inactive, sending to DLQ`);
			await env.DLQ.send({ ...msg.body, error: 'Agent not found or inactive' });
			trackDelivery(env, {
				status: 'permanent_fail',
				agentToken,
				destinationType: 'unknown',
				httpStatus: 'n/a',
				latencyMs: 0,
				attempt: msg.attempts + 1,
				error: 'agent_not_found_or_inactive',
			});
			msg.ack();
			continue;
		}

		const destinationType = detectDestination(agent.webhook_url);

		if (!agent.webhook_url.startsWith('https://')) {
			console.error(`Delivery ${id}: webhook URL is not HTTPS, sending to DLQ`);
			await env.DLQ.send({ ...msg.body, error: 'Webhook URL is not HTTPS' });
			trackDelivery(env, {
				status: 'permanent_fail',
				agentToken,
				destinationType,
				httpStatus: 'n/a',
				latencyMs: 0,
				attempt: msg.attempts + 1,
				error: 'not_https',
			});
			msg.ack();
			continue;
		}

		const formatted = formatForDestination(agent.webhook_url, payload, {
			delivery_id: id,
			client_ip,
			attempt: msg.attempts + 1,
		});

		const headers: Record<string, string> = {
			...formatted.headers,
			'X-RPR-Delivery-Id': id,
			'X-RPR-Attempt': String(msg.attempts + 1),
			'User-Agent': 'RPR-Lead-Proxy/1.0',
		};

		if (agent.hmac_secret) {
			headers['X-RPR-Signature'] = await signPayload(agent.hmac_secret, formatted.body);
		}

		try {
			const controller = new AbortController();
			const timeout = setTimeout(() => controller.abort(), DELIVERY_TIMEOUT_MS);

			const start = Date.now();
			const res = await fetch(formatted.url, {
				method: formatted.method,
				headers,
				body: formatted.body,
				signal: controller.signal,
			});
			const latencyMs = Date.now() - start;

			clearTimeout(timeout);

			const decision = classifyRetry(res.status);

			if (decision === 'success') {
				trackDelivery(env, {
					status: 'success',
					agentToken,
					destinationType,
					httpStatus: String(res.status),
					latencyMs,
					attempt: msg.attempts + 1,
				});
				msg.ack();
			} else if (decision === 'retry') {
				console.warn(`Delivery ${id}: webhook returned ${res.status}, will retry`);
				trackDelivery(env, {
					status: 'retry',
					agentToken,
					destinationType,
					httpStatus: String(res.status),
					latencyMs,
					attempt: msg.attempts + 1,
				});
				msg.retry();
			} else {
				console.error(`Delivery ${id}: permanent fail (${res.status})`);
				await env.DLQ.send({ ...msg.body, error: `HTTP ${res.status}`, status: res.status });
				trackDelivery(env, {
					status: 'permanent_fail',
					agentToken,
					destinationType,
					httpStatus: String(res.status),
					latencyMs,
					attempt: msg.attempts + 1,
				});
				msg.ack();
			}
		} catch (err) {
			const isTimeout = err instanceof DOMException && err.name === 'AbortError';
			console.warn(`Delivery ${id}: ${isTimeout ? 'timeout' : 'network error'}, will retry`);
			trackDelivery(env, {
				status: 'retry',
				agentToken,
				destinationType,
				httpStatus: isTimeout ? 'timeout' : 'network_error',
				latencyMs: isTimeout ? DELIVERY_TIMEOUT_MS : 0,
				attempt: msg.attempts + 1,
			});
			msg.retry();
		}
	}
}
