import { t } from '../stores/i18n.svelte.js';
import type {
	SmokepingHistory,
	SmokepingHistorySeries,
	SmokepingRange,
	SmokepingSample,
	SmokepingSource
} from '../api/smokeping.js';
import { formatStep, isValidRange } from './ui.js';

export function resolveSelectedRange(
	urlParam: string | null,
	preferred: SmokepingRange
): SmokepingRange {
	if (isValidRange(urlParam)) return urlParam;
	return isValidRange(preferred) ? preferred : '3h';
}

export function resolveActiveSource(
	urlParam: string | null,
	preferred: string,
	targetSources: SmokepingSource[]
): string {
	const fallback = targetSources.length > 1 ? 'all' : (targetSources[0]?.id ?? 'all');
	if (urlParam === 'all') return fallback;
	if (urlParam && targetSources.some((s) => s.id === urlParam)) return urlParam;
	if (preferred === 'all') return fallback;
	if (preferred && targetSources.some((s) => s.id === preferred)) return preferred;
	return fallback;
}

export function computeP95(series: SmokepingHistorySeries | null): number | null {
	if (!series || series.rows.length === 0) return null;
	const vals: number[] = [];
	for (const row of series.rows) {
		const med = row[0];
		if (med !== null && !Number.isNaN(med)) vals.push(med);
	}
	if (vals.length === 0) return null;
	vals.sort((a, b) => a - b);
	const idx = Math.min(vals.length - 1, Math.ceil(0.95 * vals.length) - 1);
	return vals[idx];
}

export function resolveLastSampleUpdatedAt(
	targetId: string,
	activeSource: string,
	targetSources: SmokepingSource[],
	sampleMap: Map<string, SmokepingSample>
): number | null {
	if (activeSource !== 'all') {
		return sampleMap.get(`${targetId}::${activeSource}`)?.updatedAt ?? null;
	}
	let latest: number | null = null;
	for (const src of targetSources) {
		const ts = sampleMap.get(`${targetId}::${src.id}`)?.updatedAt ?? null;
		if (ts !== null && (latest === null || ts > latest)) latest = ts;
	}
	return latest;
}

export function formatResolutionLabel(series: SmokepingHistorySeries | null): string {
	if (!series) return '—';
	const stepText = formatStep(series.step);
	if (series.nativeStep && series.step !== series.nativeStep) {
		return t('target.resolutionAggregated', {
			step: stepText,
			nativeStep: formatStep(series.nativeStep)
		});
	}
	return t('target.resolutionNative', { step: stepText });
}

export function formatSamplesLabel(
	primarySeries: SmokepingHistorySeries | null,
	history: SmokepingHistory | null,
	selectedRange: SmokepingRange
): string {
	if (primarySeries) {
		const known = primarySeries.statistics.medianMs?.knownPoints ?? 0;
		return t('target.samplesPoints', {
			known,
			total: primarySeries.rows.length,
			range: selectedRange
		});
	}
	if (history) {
		const avail = history.series.filter((s) => s.available).length;
		return t('target.samplesProbes', {
			available: avail,
			total: history.series.length,
			range: selectedRange
		});
	}
	return '—';
}
