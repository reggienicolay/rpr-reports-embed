import type { Env, LeadPayload, IngestResponse, QueueMessage } from '../types';
import { getAgentConfig, isValidToken } from '../services/agent-config';
import { checkDuplicate, markSeen } from '../services/dedup';
import { checkRateLimit } from '../services/rate-limiter';
import { trackIngest } from '../services/telemetry';
import { detectDestination } from '../delivery/formatters';
import { verifyTurnstile } from '../services/turnstile';

export async function handleIngest(
	request: Request,
	env: Env,
	agentToken: string,
	clientIp: string
): Promise<Response> {
	if (!isValidToken(agentToken)) {
		trackIngest(env, { status: 'error', agentToken, error: 'invalid_token' });
		return jsonError('Invalid agent token format', 400);
	}

	const agent = await getAgentConfig(env.DB, agentToken);
	if (!agent) {
		trackIngest(env, { status: 'error', agentToken, error: 'not_found' });
		return jsonError('Agent not found', 404);
	}
	if (!agent.active) {
		trackIngest(env, { status: 'error', agentToken, destinationType: detectDestination(agent.webhook_url), error: 'inactive' });
		return jsonError('Agent account is inactive', 403);
	}

	const destinationType = detectDestination(agent.webhook_url);

	const contentType = request.headers.get('content-type') || '';
	if (!contentType.includes('application/json')) {
		trackIngest(env, { status: 'error', agentToken, destinationType, error: 'invalid_content_type' });
		return jsonError('Content-Type must be application/json', 415);
	}

	const contentLength = parseInt(request.headers.get('content-length') || '0', 10);
	if (contentLength > 65_536) {
		trackIngest(env, { status: 'error', agentToken, destinationType, error: 'body_too_large' });
		return jsonError('Request body too large (max 64KB)', 413);
	}

	let payload: LeadPayload;
	try {
		payload = await request.json() as LeadPayload;
	} catch {
		trackIngest(env, { status: 'error', agentToken, destinationType, error: 'invalid_json' });
		return jsonError('Invalid JSON body', 400);
	}

	const widgetVersion = payload._meta?.widget_version || 'unknown';

	if (!payload.email && !payload.phone) {
		trackIngest(env, { status: 'error', agentToken, destinationType, widgetVersion, error: 'missing_contact' });
		return jsonError('At least one of email or phone is required', 400);
	}

	const turnstileToken = payload.cf_turnstile_response;
	if (turnstileToken) {
		const result = await verifyTurnstile(env.TURNSTILE_SECRET_KEY, turnstileToken, clientIp);
		if (result.success) {
			trackIngest(env, { status: 'turnstile_pass', agentToken, destinationType, widgetVersion });
		} else {
			trackIngest(env, { status: 'turnstile_fail', agentToken, destinationType, widgetVersion, error: result.error });
			return Response.json(
				{ status: 'error', error: 'Bot detected' } satisfies IngestResponse,
				{ status: 403, headers: corsHeaders() }
			);
		}
	}

	const rateCheck = await checkRateLimit(env.RATE_LIMITER, agentToken, clientIp, agent.rate_limit_per_min);
	if (!rateCheck.allowed) {
		trackIngest(env, { status: 'rate_limited', agentToken, destinationType, widgetVersion });
		return Response.json(
			{ status: 'error', error: 'Rate limit exceeded' } satisfies IngestResponse,
			{
				status: 429,
				headers: { ...corsHeaders(), 'Retry-After': String(rateCheck.retryAfter ?? 60) },
			}
		);
	}

	const isDuplicate = await checkDuplicate(env.IDEMPOTENCY, agentToken, payload);
	if (isDuplicate) {
		trackIngest(env, { status: 'duplicate', agentToken, destinationType, widgetVersion });
		return Response.json(
			{ status: 'duplicate' } satisfies IngestResponse,
			{ status: 200, headers: corsHeaders() }
		);
	}

	const messageId = crypto.randomUUID();

	delete payload.cf_turnstile_response;

	const message: QueueMessage = {
		id: messageId,
		agentToken,
		payload,
		client_ip: clientIp,
		received_at: new Date().toISOString(),
	};

	await env.LEAD_QUEUE.send(message);
	await markSeen(env.IDEMPOTENCY, agentToken, payload);

	trackIngest(env, { status: 'queued', agentToken, destinationType, widgetVersion });

	return Response.json(
		{ status: 'queued', id: messageId } satisfies IngestResponse,
		{ status: 202, headers: corsHeaders() }
	);
}

function jsonError(error: string, status: number): Response {
	return Response.json(
		{ status: 'error', error } satisfies IngestResponse,
		{ status, headers: corsHeaders() }
	);
}

export function corsHeaders(): Record<string, string> {
	return {
		'Access-Control-Allow-Origin': '*',
		'Access-Control-Allow-Methods': 'POST, GET, PUT, DELETE, OPTIONS',
		'Access-Control-Allow-Headers': 'Content-Type, Authorization',
	};
}
