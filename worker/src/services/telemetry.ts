import type { Env } from '../types';

export function trackIngest(env: Env, data: {
	status: string;
	agentToken: string;
	destinationType?: string;
	widgetVersion?: string;
	error?: string;
}): void {
	try {
		env.ANALYTICS.writeDataPoint({
			blobs: [
				'ingest',
				data.status,
				data.agentToken,
				data.destinationType || 'unknown',
				data.widgetVersion || 'unknown',
				data.error || '',
			],
			doubles: [1],
			indexes: [data.agentToken],
		});
	} catch (_) {
		// Telemetry must never break the request pipeline
	}
}

export function trackDelivery(env: Env, data: {
	status: string;
	agentToken: string;
	destinationType: string;
	httpStatus: string;
	latencyMs: number;
	attempt: number;
	error?: string;
}): void {
	try {
		env.ANALYTICS.writeDataPoint({
			blobs: [
				'delivery',
				data.status,
				data.agentToken,
				data.destinationType,
				data.httpStatus,
				data.error || '',
			],
			doubles: [1, data.latencyMs, data.attempt],
			indexes: [data.agentToken],
		});
	} catch (_) {
		// Telemetry must never break the delivery pipeline
	}
}

export function trackWidgetLoad(env: Env, data: {
	displayMode: string;
	formMode: string;
	widgetVersion: string;
	deliveryMode: string;
	pageHostname: string;
	pagePath: string;
	agentToken: string;
}): void {
	try {
		env.ANALYTICS.writeDataPoint({
			blobs: [
				'widget_load',
				data.displayMode,
				data.formMode,
				data.widgetVersion,
				data.deliveryMode,
				data.pageHostname,
				data.pagePath,
				data.agentToken,
			],
			doubles: [1],
			indexes: [data.agentToken],
		});
	} catch (_) {
		// Telemetry must never break the beacon endpoint
	}
}
