import { t } from '../stores/i18n.svelte.js';
import { compareChartIds, resolveNavDisplay, type Locale } from '../config/index.js';
import type {
	SmokepingChartDef,
	SmokepingChartEntry,
	SmokepingManifest,
	SmokepingSample,
	SmokepingSource,
	SmokepingSummary
} from '../api/smokeping.js';
import type { NavItem, SidebarGroup } from './navigation.js';
import { formatHktDateTime } from './time.js';
import { formatMs, formatPercent } from './ui.js';

type StatusTone = 'default' | 'ok' | 'warn' | 'error';

interface ProbeHealth {
	healthy: number;
	warn: number;
	error: number;
	inactive: number;
}

export interface KpiData {
	targetCount: number;
	targetBreakdown: string;
	activeProbes: number;
	totalProbes: number;
	globalMedianMs: number | null;
	lossAlertCount: number;
	health: ProbeHealth;
}

export interface RankingCardData {
	def: SmokepingChartDef;
	entries: SmokepingChartEntry[];
}

export interface MatrixData {
	sources: SmokepingSource[];
	groups: SidebarGroup[];
}

export function computeHomeKpi(
	manifest: SmokepingManifest | null,
	summary: SmokepingSummary | null,
	navItems: NavItem[],
	selectedSourceId: string | null,
	locale: Locale
): KpiData | null {
	if (!manifest || !summary) return null;

	const leafTargets = manifest.targets.filter((target) => target.sources.length > 0);
	const sectionNavs = navItems.filter((n) => !n.builtin);
	const targetBreakdown = sectionNavs
		.map((nav) => {
			const count = leafTargets.filter(
				(target) => target.id === nav.id || target.id.startsWith(`${nav.id}.`)
			).length;
			if (count === 0) return null;
			const { shortLabel } = resolveNavDisplay(nav, locale);
			return `${count} ${shortLabel}`;
		})
		.filter((part): part is string => part !== null)
		.join(' / ');

	const scopedSamples = selectedSourceId
		? summary.samples.filter((s) => s.source === selectedSourceId)
		: summary.samples;

	const health: ProbeHealth = { healthy: 0, warn: 0, error: 0, inactive: 0 };
	for (const sample of scopedSamples) {
		if (!sample.available || sample.stale) {
			health.inactive += 1;
			continue;
		}
		const tone = lossTone(sample.lossPercent);
		if (tone === 'error') health.error += 1;
		else if (tone === 'warn') health.warn += 1;
		else health.healthy += 1;
	}

	const availableSamples = scopedSamples.filter((s) => s.available && !s.stale);
	const medians = availableSamples
		.map((s) => s.medianMs)
		.filter((v): v is number => v !== null)
		.sort((a, b) => a - b);

	const globalMedianMs = medians.length > 0 ? medians[Math.floor(medians.length / 2)] : null;

	return {
		targetCount: leafTargets.length,
		targetBreakdown,
		activeProbes: health.healthy + health.warn + health.error,
		totalProbes: scopedSamples.length,
		globalMedianMs,
		lossAlertCount: health.warn + health.error,
		health
	};
}

export function computeRankings(
	manifest: SmokepingManifest | null,
	summary: SmokepingSummary | null,
	selectedSourceId: string | null
): RankingCardData[] | null {
	if (!manifest || !summary) return null;
	const defs = [...manifest.presentation.charts].sort((a, b) => compareChartIds(a.id, b.id));
	return defs.map((def) => {
		const raw = summary.charts[def.id] ?? [];
		const entries = selectedSourceId ? raw.filter((e) => e.source === selectedSourceId) : raw;
		return { def, entries };
	});
}

export function sampleCellClass(sample: SmokepingSample | undefined): string {
	if (!sample || !sample.available || sample.stale) {
		return 'sample-cell--muted';
	}
	const tone = lossTone(sample.lossPercent);
	if (tone === 'error') return 'sample-cell--error';
	if (tone === 'warn') return 'sample-cell--warn';
	return '';
}

export function sampleTooltip(sample: SmokepingSample | undefined, sourceName: string): string {
	if (!sample) return `${sourceName}: ${t('home.noProbeConfigured')}`;
	if (!sample.available) return `${sourceName}: ${t('home.unavailable')}`;
	const validPings = sample.pingsMs.filter((v): v is number => v !== null);
	const min = validPings.length > 0 ? Math.min(...validPings) : null;
	const max = validPings.length > 0 ? Math.max(...validPings) : null;
	const parts = [
		sourceName,
		`med ${formatMs(sample.medianMs)}`,
		min !== null && max !== null ? `range ${formatMs(min)}–${formatMs(max)}` : null,
		`loss ${formatPercent(sample.lossPercent)}`,
		`${t('home.sampleUpdatedAt')}: ${formatHktDateTime(sample.updatedAt, { seconds: true })}`,
		sample.stale ? t('home.stale') : null
	].filter(Boolean);
	return parts.join(' / ');
}

export function lossTone(value: number | null | undefined): StatusTone {
	const v = value ?? 0;
	if (v >= 50) return 'error';
	if (v > 0) return 'warn';
	return 'default';
}
