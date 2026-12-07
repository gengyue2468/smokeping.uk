import { historyRequest } from './history-requests.js';
import type { AxiosRequestConfig } from 'axios';
import { http } from './http.js';

export type SmokepingRange = '3h' | '10h' | '30h' | '10d' | '360d';
export type SmokepingCf = 'AVERAGE' | 'MIN' | 'MAX';
export type SmokepingChartMetric = 'stddev' | 'max' | 'loss' | 'median';
export type SmokepingChartUnit = 'ms' | 'percent';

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

export interface SmokepingArchive {
	cf: SmokepingCf;
	steps: number;
	rows: number;
	resolution: number;
}

export interface SmokepingDetailRange {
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

export interface SmokepingPresentation {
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

export interface SmokepingStatistics {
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

export interface SmokepingHistoryParams {
	target: string;
	sources: string | string[];
	range?: SmokepingRange;
	start?: number;
	end?: number;
	points?: number;
	cf?: SmokepingCf;
}

const preparedHistory = new Map<string, SmokepingHistory>();

function historyKey(params: SmokepingHistoryParams) {
	return JSON.stringify({
		...params,
		sources: Array.isArray(params.sources) ? params.sources.join(',') : params.sources
	});
}

export function installPreparedHistory(entries: Array<[SmokepingHistoryParams, SmokepingHistory]>) {
	preparedHistory.clear();
	for (const [params, data] of entries) preparedHistory.set(historyKey(params), data);
}

export function clearPreparedHistory() {
	preparedHistory.clear();
}

export const smokepingApi = {
	getSync(config?: AxiosRequestConfig) {
		return http.get<SmokepingSync>('/smokeping/sync', config);
	},

	getTargets(config?: AxiosRequestConfig) {
		return http.get<SmokepingManifest>('/smokeping/targets', config);
	},

	getSummary(config?: AxiosRequestConfig) {
		return http.get<SmokepingSummary>('/smokeping/summary', config);
	},

	getHistory(params: SmokepingHistoryParams, config?: AxiosRequestConfig) {
		const key = historyKey(params);
		const prepared = preparedHistory.get(key);
		if (prepared && !config?.signal?.aborted) {
			preparedHistory.delete(key);
			return Promise.resolve(prepared);
		}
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
			() => http.get<SmokepingHistory>('/smokeping/history', { ...config, params: query }),
			config?.signal as AbortSignal | undefined
		);
	}
};
