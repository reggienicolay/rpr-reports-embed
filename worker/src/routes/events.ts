import type { Env } from '../types';
import { trackWidgetLoad } from '../services/telemetry';
import { corsHeaders } from './ingest';

export async function handleEvents(
	request: Request,
	env: Env,
): Promise<Response> {
	try {
		let body: Record<string, unknown>;
		try {
			const text = await request.text();
			body = JSON.parse(text);
		} catch {
			return new Response(null, { status: 204, headers: corsHeaders() });
		}

		const agentToken = String(body.agentToken || 'unknown');
		const pageHostname = String(body.pageHostname || 'unknown');
		const pagePath = String(body.pagePath || '/');

		trackWidgetLoad(env, {
			displayMode: String(body.displayMode || 'unknown'),
			formMode: String(body.formMode || 'unknown'),
			widgetVersion: String(body.version || 'unknown'),
			deliveryMode: String(body.deliveryMode || 'unknown'),
			pageHostname,
			pagePath,
			agentToken,
		});

		if (agentToken !== 'unknown' && pageHostname !== 'unknown') {
			try {
				await env.DB.prepare(`
					INSERT INTO deploy_sites (agent_token, hostname, path, widget_version, last_seen_at)
					VALUES (?, ?, ?, ?, datetime('now'))
					ON CONFLICT(agent_token, hostname, path) DO UPDATE SET
						widget_version = excluded.widget_version,
						last_seen_at = datetime('now'),
						load_count = load_count + 1
				`).bind(agentToken, pageHostname, pagePath, String(body.version || 'unknown')).run();
			} catch (_) {
				// D1 UPSERT failure must not break the beacon response
			}
		}

		return new Response(null, { status: 204, headers: corsHeaders() });
	} catch (_) {
		return new Response(null, { status: 204, headers: corsHeaders() });
	}
}
