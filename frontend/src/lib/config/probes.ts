import type { MessageKey } from './locales/index.js';

export type ProbeCategory = 'icmp' | 'dns' | 'http' | 'tcp';

export interface ProbeTerminology {
	category: ProbeCategory;
	avgLossHeaderKey: MessageKey;
	shortLossHeaderKey: MessageKey;
	medianLegendKey: MessageKey;
	spreadLegendKey: MessageKey;
	lossLegendKey: MessageKey;
	countKey: MessageKey;
	fullLossKey: MessageKey;
}

export const PROBE_MATCHERS: Array<{ category: ProbeCategory; pattern: RegExp }> = [
	{ category: 'dns', pattern: /dns/i },
	{ category: 'http', pattern: /http|curl|web/i },
	{ category: 'tcp', pattern: /tcp|ssh/i },
	{ category: 'icmp', pattern: /fping|ping|icmp/i }
];

export const PROBE_TERMS: Record<ProbeCategory, ProbeTerminology> = {
	icmp: {
		category: 'icmp',
		avgLossHeaderKey: 'metric.avgLoss',
		shortLossHeaderKey: 'metric.loss',
		medianLegendKey: 'chart.medianRtt',
		spreadLegendKey: 'chart.pingSpread',
		lossLegendKey: 'chart.packetLoss',
		countKey: 'target.pingsCount',
		fullLossKey: 'common.lossPercent'
	},
	dns: {
		category: 'dns',
		avgLossHeaderKey: 'metric.avgFail',
		shortLossHeaderKey: 'metric.fail',
		medianLegendKey: 'chart.medianQuery',
		spreadLegendKey: 'chart.querySpread',
		lossLegendKey: 'chart.queryFailure',
		countKey: 'target.queriesCount',
		fullLossKey: 'common.failPercent'
	},
	http: {
		category: 'http',
		avgLossHeaderKey: 'metric.avgFail',
		shortLossHeaderKey: 'metric.fail',
		medianLegendKey: 'chart.medianResponse',
		spreadLegendKey: 'chart.requestSpread',
		lossLegendKey: 'chart.requestFailure',
		countKey: 'target.requestsCount',
		fullLossKey: 'common.failPercent'
	},
	tcp: {
		category: 'tcp',
		avgLossHeaderKey: 'metric.avgFail',
		shortLossHeaderKey: 'metric.fail',
		medianLegendKey: 'chart.medianRtt',
		spreadLegendKey: 'chart.probeSpread',
		lossLegendKey: 'chart.probeFailure',
		countKey: 'target.probesCount',
		fullLossKey: 'common.failPercent'
	}
};

export function resolveProbeCategory(probe: string | null | undefined): ProbeCategory {
	if (!probe) return 'icmp';
	for (const entry of PROBE_MATCHERS) {
		if (entry.pattern.test(probe)) return entry.category;
	}
	return 'icmp';
}

export function getProbeTerms(probe: string | null | undefined): ProbeTerminology {
	return PROBE_TERMS[resolveProbeCategory(probe)];
}
