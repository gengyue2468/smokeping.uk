import {
	compareChartIds,
	formatHktDateTime,
	resolveNavDisplay,
	t,
	type Locale,
	type NavItem,
	type SidebarGroup,
	type SmokepingChartDef,
	type SmokepingChartEntry,
	type SmokepingManifest,
	type SmokepingSample,
	type SmokepingSource,
	type SmokepingSummary
} from '#lib';
import { formatMs, formatPercent } from '#lib/utils/ui.js';

export interface KpiData {
	targetCount: number;
	targetBreakdown: string;
	activeProbes: number;
	totalProbes: number;
	sourceCount: number;
	globalMedianMs: number | null;
	lossAlertCount: number;
}

export interface RankingCardData {
	def: SmokepingChartDef;
	entries: SmokepingChartEntry[];
}

export interface MatrixData {
	sources: SmokepingSource[];
	groups: SidebarGroup[];
}

export const SAMPLE_KPI: KpiData = {
	targetCount: 33,
	targetBreakdown: '17 servers / 4 DNS / 12 NS',
	activeProbes: 163,
	totalProbes: 163,
	sourceCount: 5,
	globalMedianMs: 42.8,
	lossAlertCount: 6
};

export const SAMPLE_RANKINGS: RankingCardData[] = [
	{
		def: { id: 'loss', metric: 'loss', limit: 5, unit: 'percent', title: 'Top Packet Loss' },
		entries: [
			{ target: 'Servers.AsiaPacific.cn_east_sha', source: 'ca-east-yyz', value: 100 },
			{ target: 'Servers.AsiaPacific.ap_southeast_sin_bgp_0', source: 'cn-east-sha', value: 75 },
			{ target: 'Nameservers.Bunny.coco_bunny_net_dns', source: 'cn-east-sha', value: 60 },
			{ target: 'Nameservers.Bunny.kiki_bunny_net_dns', source: 'cn-east-sha', value: 55 }
		]
	},
	{
		def: {
			id: 'median',
			metric: 'median',
			limit: 5,
			unit: 'ms',
			title: 'Top Median Roundtrip Time'
		},
		entries: [
			{ target: 'Servers.Europe.eu_west_rbx', source: 'ap-southeast-sin', value: 313 },
			{ target: 'Servers.NorthAmerica.ca_east_yul', source: 'ap-southeast-sin', value: 279 },
			{ target: 'Servers.NorthAmerica.ca_east_yul', source: 'cn-east-sha', value: 273 },
			{ target: 'Servers.Europe.eu_central_fra', source: 'cn-east-sha', value: 260 }
		]
	},
	{
		def: { id: 'max', metric: 'max', limit: 5, unit: 'ms', title: 'Top Max Roundtrip Time' },
		entries: [
			{ target: 'Servers.AsiaPacific.ap_east_hkg_hkix', source: 'ap-southeast-sin', value: 572 },
			{ target: 'Servers.Europe.eu_west_rbx', source: 'ap-southeast-sin', value: 335 },
			{ target: 'Servers.NorthAmerica.ca_east_yul', source: 'ap-southeast-sin', value: 286 },
			{ target: 'Servers.NorthAmerica.ca_east_yul', source: 'cn-east-sha', value: 285 }
		]
	},
	{
		def: {
			id: 'stddev',
			metric: 'stddev',
			limit: 4,
			unit: 'ms',
			title: 'Top Standard Deviation'
		},
		entries: [
			{ target: 'Servers.AsiaPacific.ap_east_hkg_hkix', source: 'ap-southeast-sin', value: 82.9 },
			{ target: 'Nameservers.Custom.b_ns_gy_run_dns', source: 'cn-east-sha', value: 18.9 },
			{
				target: 'Nameservers.Cloudflare.clarissa_ns_cloudflare_com_dns',
				source: 'ap-southeast-sin',
				value: 16.6
			},
			{ target: 'Nameservers.Bunny.coco_bunny_net_dns', source: 'ap-southeast-sin', value: 15.0 }
		]
	}
];

export const SAMPLE_MATRIX: MatrixData = {
	sources: [
		{ id: 'cn-east-sha', name: 'Shanghai', color: '#3b82f6' },
		{ id: 'eu-central-nue', name: 'Nuremberg', color: '#f59e0b' },
		{ id: 'ap-southeast-sin', name: 'Singapore', color: '#10b981' },
		{ id: 'ap-northeast-tyo', name: 'Tokyo', color: '#8b5cf6' },
		{ id: 'ca-east-yyz', name: 'Montreal', color: '#ec4899' }
	],
	groups: [
		{
			id: 'sample-ap',
			navId: 'Servers',
			label: 'Asia & Pacific',
			items: [
				{
					id: 's1',
					label: 'ap-east-hkg-hkix',
					title: '',
					navId: 'Servers',
					kind: 'target',
					targetId: 's1'
				},
				{
					id: 's2',
					label: 'ap-northeast-tyo-bgp',
					title: '',
					navId: 'Servers',
					kind: 'target',
					targetId: 's2'
				},
				{
					id: 's3',
					label: 'ap-southeast-sin-bgp-0',
					title: '',
					navId: 'Servers',
					kind: 'target',
					targetId: 's3'
				},
				{
					id: 's4',
					label: 'cn-east-sha',
					title: '',
					navId: 'Servers',
					kind: 'target',
					targetId: 's4'
				}
			]
		},
		{
			id: 'sample-dns',
			navId: 'PublicDNS',
			label: 'Public DNS',
			items: [
				{
					id: 'd1',
					label: 'Cloudflare 1.1.1.1',
					title: '',
					navId: 'PublicDNS',
					kind: 'target',
					targetId: 'd1'
				},
				{
					id: 'd2',
					label: 'Google 8.8.8.8',
					title: '',
					navId: 'PublicDNS',
					kind: 'target',
					targetId: 'd2'
				},
				{
					id: 'd3',
					label: 'AliDNS 223.5.5.5',
					title: '',
					navId: 'PublicDNS',
					kind: 'target',
					targetId: 'd3'
				}
			]
		}
	]
};

export function computeHomeKpi(
	manifest: SmokepingManifest | null,
	summary: SmokepingSummary | null,
	navItems: NavItem[],
	visibleSourceCount: number,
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

	const availableSamples = scopedSamples.filter((s) => s.available && !s.stale);
	const medians = availableSamples
		.map((s) => s.medianMs)
		.filter((v): v is number => v !== null)
		.sort((a, b) => a - b);

	const globalMedianMs = medians.length > 0 ? medians[Math.floor(medians.length / 2)] : null;
	const lossAlertCount = availableSamples.filter(
		(s) => s.lossPercent !== null && s.lossPercent > 0
	).length;

	return {
		targetCount: leafTargets.length,
		targetBreakdown,
		activeProbes: availableSamples.length,
		totalProbes: scopedSamples.length,
		sourceCount: visibleSourceCount,
		globalMedianMs,
		lossAlertCount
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
		return 'text-ink-muted';
	}
	const loss = sample.lossPercent ?? 0;
	if (loss >= 50) return 'bg-status-error-bg/70 text-status-error';
	if (loss > 0) return 'bg-status-warn-bg/60 text-status-warn';
	return 'text-ink';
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

export function rankingBadgeClass(
	metric: SmokepingChartDef['metric'] | undefined,
	value: number
): string {
	if (metric === 'loss' && value >= 50) return 'bg-status-error-bg/70 text-status-error';
	if (metric === 'loss' && value > 0) return 'bg-status-warn-bg/60 text-status-warn';
	return 'bg-surface-tertiary text-ink-secondary';
}
