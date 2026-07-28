import type { Env } from '../types';

interface AERow {
	agent_token: string;
	event_type: string;
	status: string;
	destination_type: string;
	event_count: number;
	avg_latency: number | null;
}

interface AgentDayStats {
	queued: number;
	delivered: number;
	failed: number;
	duplicated: number;
	rateLimited: number;
	avgLatency: number;
	widgetLoads: number;
	destinationType: string;
}

function getYesterdayUTC(): string {
	const d = new Date();
	d.setUTCDate(d.getUTCDate() - 1);
	return d.toISOString().slice(0, 10);
}

async function queryAnalyticsEngine(env: Env, date: string): Promise<AERow[]> {
	const nextDate = new Date(date + 'T00:00:00Z');
	nextDate.setUTCDate(nextDate.getUTCDate() + 1);
	const nextDateStr = nextDate.toISOString().slice(0, 10);

	const query = `
		SELECT
			index1 AS agent_token,
			blob1 AS event_type,
			blob2 AS status,
			blob4 AS destination_type,
			SUM(_sample_interval) AS event_count,
			AVG(double2) AS avg_latency
		FROM rpr_lead_events
		WHERE
			timestamp >= toDateTime('${date} 00:00:00')
			AND timestamp < toDateTime('${nextDateStr} 00:00:00')
		GROUP BY agent_token, event_type, status, destination_type
	`;

	const response = await fetch(
		`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`,
		{
			method: 'POST',
			headers: {
				'Authorization': `Bearer ${env.CF_API_TOKEN}`,
				'Content-Type': 'text/plain',
			},
			body: query,
		}
	);

	if (!response.ok) {
		const text = await response.text();
		throw new Error(`Analytics Engine query failed (${response.status}): ${text}`);
	}

	const result = await response.json() as { data: AERow[] };
	return result.data || [];
}

function groupByAgent(rows: AERow[]): Map<string, AgentDayStats> {
	const agents = new Map<string, AgentDayStats>();

	const destCounts = new Map<string, Map<string, number>>();

	for (const row of rows) {
		if (!agents.has(row.agent_token)) {
			agents.set(row.agent_token, {
				queued: 0,
				delivered: 0,
				failed: 0,
				duplicated: 0,
				rateLimited: 0,
				avgLatency: 0,
				widgetLoads: 0,
				destinationType: 'unknown',
			});
		}
		const stats = agents.get(row.agent_token)!;
		const count = Math.round(row.event_count || 0);

		if (row.event_type === 'ingest') {
			if (row.status === 'queued') stats.queued += count;
			else if (row.status === 'duplicate') stats.duplicated += count;
			else if (row.status === 'rate_limited') stats.rateLimited += count;
		} else if (row.event_type === 'delivery') {
			if (row.status === 'success') {
				stats.delivered += count;
				if (row.avg_latency) stats.avgLatency = row.avg_latency;
			} else if (row.status === 'permanent_fail') {
				stats.failed += count;
			}
		} else if (row.event_type === 'widget_load') {
			stats.widgetLoads += count;
		}

		if (row.destination_type && row.destination_type !== 'unknown') {
			if (!destCounts.has(row.agent_token)) {
				destCounts.set(row.agent_token, new Map());
			}
			const dc = destCounts.get(row.agent_token)!;
			dc.set(row.destination_type, (dc.get(row.destination_type) || 0) + count);
		}
	}

	for (const [token, dc] of destCounts) {
		const stats = agents.get(token);
		if (stats) {
			let maxType = 'unknown';
			let maxCount = 0;
			for (const [type, count] of dc) {
				if (count > maxCount) { maxType = type; maxCount = count; }
			}
			stats.destinationType = maxType;
		}
	}

	return agents;
}

export async function aggregateDailyStats(env: Env): Promise<void> {
	const yesterday = getYesterdayUTC();

	try {
		console.log(`[cron] Aggregating daily stats for ${yesterday}`);

		const rows = await queryAnalyticsEngine(env, yesterday);

		if (rows.length === 0) {
			console.log(`[cron] No data for ${yesterday}, skipping`);
			return;
		}

		const agentStats = groupByAgent(rows);
		let upserted = 0;

		for (const [token, stats] of agentStats) {
			try {
				await env.DB.prepare(`
					INSERT INTO daily_stats
						(agent_token, date, leads_queued, leads_delivered,
						 leads_failed, leads_duplicated, leads_rate_limited,
						 avg_latency_ms, widget_loads, destination_type, updated_at)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
					ON CONFLICT(agent_token, date) DO UPDATE SET
						leads_queued = excluded.leads_queued,
						leads_delivered = excluded.leads_delivered,
						leads_failed = excluded.leads_failed,
						leads_duplicated = excluded.leads_duplicated,
						leads_rate_limited = excluded.leads_rate_limited,
						avg_latency_ms = excluded.avg_latency_ms,
						widget_loads = excluded.widget_loads,
						destination_type = excluded.destination_type,
						updated_at = datetime('now')
				`).bind(
					token, yesterday,
					stats.queued, stats.delivered,
					stats.failed, stats.duplicated, stats.rateLimited,
					Math.round(stats.avgLatency),
					stats.widgetLoads, stats.destinationType,
				).run();
				upserted++;
			} catch (err) {
				console.error(`[cron] Failed to UPSERT stats for ${token}:`, err);
			}
		}

		console.log(`[cron] Done: ${upserted} agents aggregated for ${yesterday}`);
	} catch (err) {
		console.error(`[cron] Daily aggregation failed:`, err);
	}
}
