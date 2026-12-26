import { historyRequest } from './history-requests.js';
import { http, type HttpRequestConfig } from './http.js';

export type SmokepingRange = '3h' | '10h' | '30h' | '10d' | '360d';
type SmokepingCf = 'AVERAGE' | 'MIN' | 'MAX';
type SmokepingChartMetric = 'stddev' | 'max' | 'loss' | 'median';
type SmokepingChartUnit = 'ms' | 'percent';

export interface SmokepingSource {
	id: string;
	name: string;
	color: string | null;
}

export interface SmokepingTarget {
	id: string;
	parent: string | null;
	menu: string;
	title: string;
	probe: string | null;
	step: number;
	pings: number;
	sources: string[];
	host?: string;
	remark?: string;
	lookup?: string;
	authoritative?: string;
	require_noerror?: string;
}

interface SmokepingArchive {
	cf: SmokepingCf;
	steps: number;
	rows: number;
	resolution: number;
}

interface SmokepingDetailRange {
	title: string;
	range: SmokepingRange;
}

export interface SmokepingChartDef {
	id: string;
	metric: SmokepingChartMetric;
	limit: number;
	unit: SmokepingChartUnit;
	menu?: string;
	title?: string;
	format?: string;
}

interface SmokepingPresentation {
	overviewSeconds: number;
	detailRanges: SmokepingDetailRange[];
	charts: SmokepingChartDef[];
}

export interface SmokepingManifest {
	version: 1;
	step: number;
	pings: number;
	sources: SmokepingSource[];
	targets: SmokepingTarget[];
	ranges: Record<SmokepingRange, number>;
	archives: SmokepingArchive[];
	presentation: SmokepingPresentation;
	chartLimits: Record<string, number>;
}

export interface SmokepingSample {
	target: string;
	source: string;
	updatedAt: number | null;
	medianMs: number | null;
	lossPercent: number | null;
	uptimeSeconds: number | null;
	pingsMs: Array<number | null>;
	stale: boolean;
	available: boolean;
}

export interface SmokepingChartEntry {
	target: string;
	source: string;
	value: number;
}

export interface SmokepingSummary {
	version: 1;
	generatedAt: number;
	samples: SmokepingSample[];
	charts: Record<string, SmokepingChartEntry[]>;
}

export interface SmokepingSync {
	generation?: string;
	version: 1;
	completedAt: number;
}

export function isValidSync(
	value: unknown
): value is { version: 1; completedAt: number; generation?: string } {
	if (!value || typeof value !== 'object') return false;
	const sync = value as Record<string, unknown>;
	return (
		sync.version === 1 &&
		(sync.generation === undefined ||
			(typeof sync.generation === 'string' && /^[0-9a-f]{32}$/.test(sync.generation))) &&
		typeof sync.completedAt === 'number' &&
		Number.isSafeInteger(sync.completedAt) &&
		sync.completedAt > 0
	);
}

interface SmokepingStatistics {
	min: number | null;
	max: number | null;
	average: number | null;
	last: number | null;
	stddev: number | null;
	knownPoints: number;
}

export interface SmokepingHistorySeries {
	source: string;
	available: boolean;
	start: number;
	step: number;
	nativeStep?: number;
	rows: Array<Array<number | null>>;
	statistics: {
		medianMs?: SmokepingStatistics;
		lossPercent?: SmokepingStatistics;
	};
}

export interface SmokepingHistory {
	version: 1;
	target: string;
	start: number;
	end: number;
	cf: SmokepingCf;
	pings: number;
	columns: string[];
	series: SmokepingHistorySeries[];
}

interface SmokepingHistoryParams {
	target: string;
	sources: string | string[];
	range?: SmokepingRange;
	start?: number;
	end?: number;
	points?: number;
	cf?: SmokepingCf;
}

export const smokepingApi = {
	getSync(config?: HttpRequestConfig) {
		return http.get<SmokepingSync>('/sync', config);
	},

	getTargets(config?: HttpRequestConfig) {
		return http.get<SmokepingManifest>('/targets', config);
	},

	getSummary(config?: HttpRequestConfig) {
		return http.get<SmokepingSummary>('/summary', config);
	},

	getHistory(params: SmokepingHistoryParams, config?: HttpRequestConfig) {
		const query: Record<string, string | number> = {
			target: params.target,
			sources: Array.isArray(params.sources) ? params.sources.join(',') : params.sources
		};
		if (params.range !== undefined) query.range = params.range;
		if (params.start !== undefined) query.start = params.start;
		if (params.end !== undefined) query.end = params.end;
		if (params.points !== undefined) query.points = params.points;
		if (params.cf !== undefined) query.cf = params.cf;

		return historyRequest(
			() => http.get<SmokepingHistory>('/history', { ...config, params: query }),
			config?.signal
		);
	}
};
