<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Skeleton } from 'skullet/svelte';
	import { Reload } from 'svelte-radix';
	import ChartMetricIcon from '#lib/components/ChartMetricIcon.svelte';
	import ChartPreview from '#lib/components/ChartPreview.svelte';
	import Dialog from '#lib/components/Dialog.svelte';
	import ExpandIcon from '#lib/components/ExpandIcon.svelte';
	import SidePeekButton from '#lib/components/SidePeekButton.svelte';
	import Tabs, { type TabItem } from '#lib/components/Tabs.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import {
		chartHref,
		compareChartIds,
		formatHktDateTime,
		getProbeTerms,
		groupHref,
		i18n,
		preferences,
		resolveChartLabel,
		resolveGroupLabel,
		resolveNavDisplay,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingStore,
		t,
		targetHref,
		type SidebarGroup,
		type SmokepingChartDef,
		type SmokepingChartEntry,
		type SmokepingSample,
		type SmokepingSource
	} from '#lib';

	const selectedSourceId = $derived(page.url.searchParams.get('source'));

	type PeekModal =
		{ kind: 'ranking'; card: RankingCardData } | { kind: 'group'; group: SidebarGroup } | null;

	let peekModal = $state<PeekModal>(null);
	let peekOpen = $state(false);
	let peekTargetId = $state<string | null>(null);
	let peekInitialSource = $state<string | null>(null);
	let peekActiveSource = $state<string | null>(null);
	let peekActiveRange = $state<string>('3h');

	function openRankingPeek(card: RankingCardData) {
		peekModal = { kind: 'ranking', card };
		const first = card.entries[0];
		peekTargetId = first?.target ?? null;
		peekInitialSource = first?.source ?? selectedSourceId;
		peekActiveSource = peekInitialSource;
		peekActiveRange = '3h';
		peekOpen = true;
	}

	function openGroupPeek(group: SidebarGroup) {
		peekModal = { kind: 'group', group };
		const first = group.items.find((i) => i.targetId);
		peekTargetId = first?.targetId ?? null;
		peekInitialSource = selectedSourceId;
		peekActiveSource = selectedSourceId;
		peekActiveRange = '3h';
		peekOpen = true;
	}

	// Redirect legacy SmokePing ?target=A.B.C links to /targets/A/B/C
	$effect(() => {
		const legacyTarget = page.url.searchParams.get('target');
		if (legacyTarget) {
			void goto(targetHref(legacyTarget), { replace: true });
		}
	});

	function setSelectedSource(id: string) {
		const url = new URL(page.url.href);
		if (id === '__all__') {
			url.searchParams.delete('source');
		} else {
			url.searchParams.set('source', id);
		}
		void goto(`${url.pathname}${url.search}`, { replace: true });
	}

	const isReady = $derived(smokepingStore.manifest !== null && smokepingStore.summary !== null);
	const isLoading = $derived(
		(smokepingStore.loadingManifest || smokepingStore.loadingSummary) && !isReady
	);
	const loadError = $derived(smokepingStore.manifestError ?? smokepingStore.summaryError);

	const visibleSources = $derived<SmokepingSource[]>(
		selectedSourceId
			? smokepingStore.probeSources.filter((s) => s.id === selectedSourceId)
			: smokepingStore.probeSources
	);

	const targetGroups = $derived<SidebarGroup[]>(
		smokepingStore.sidebarGroups.filter((g) => g.navId !== 'chart')
	);

	interface KpiData {
		targetCount: number;
		targetBreakdown: string;
		activeProbes: number;
		totalProbes: number;
		sourceCount: number;
		globalMedianMs: number | null;
		lossAlertCount: number;
	}

	const SAMPLE_KPI: KpiData = {
		targetCount: 33,
		targetBreakdown: '17 servers / 4 DNS / 12 NS',
		activeProbes: 163,
		totalProbes: 163,
		sourceCount: 5,
		globalMedianMs: 42.8,
		lossAlertCount: 6
	};

	const kpiData = $derived.by<KpiData | null>(() => {
		const manifest = smokepingStore.manifest;
		const summary = smokepingStore.summary;
		if (!manifest || !summary) return null;

		const leafTargets = manifest.targets.filter((t) => t.sources.length > 0);
		const sectionNavs = smokepingStore.navItems.filter((n) => !n.builtin);
		const targetBreakdown = sectionNavs
			.map((nav) => {
				const count = leafTargets.filter(
					(t) => t.id === nav.id || t.id.startsWith(`${nav.id}.`)
				).length;
				if (count === 0) return null;
				const { shortLabel } = resolveNavDisplay(nav, i18n.locale);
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
			sourceCount: visibleSources.length,
			globalMedianMs,
			lossAlertCount
		};
	});

	interface RankingCardData {
		def: SmokepingChartDef;
		entries: SmokepingChartEntry[];
	}

	const SAMPLE_RANKINGS: RankingCardData[] = [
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

	const rankingsData = $derived.by<RankingCardData[] | null>(() => {
		const manifest = smokepingStore.manifest;
		const summary = smokepingStore.summary;
		if (!manifest || !summary) return null;

		const defs = [...manifest.presentation.charts].sort((a, b) => compareChartIds(a.id, b.id));

		return defs.map((def) => {
			const raw = summary.charts[def.id] ?? [];
			const entries = selectedSourceId ? raw.filter((e) => e.source === selectedSourceId) : raw;
			return { def, entries };
		});
	});

	interface MatrixData {
		sources: SmokepingSource[];
		groups: SidebarGroup[];
	}

	const SAMPLE_MATRIX: MatrixData = {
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

	const matrixData = $derived<MatrixData | null>(
		isReady ? { sources: visibleSources, groups: targetGroups } : null
	);

	function formatMsNum(value: number | null): string {
		if (value === null) return '—';
		if (value < 10) return value.toFixed(2);
		if (value < 100) return value.toFixed(1);
		return String(Math.round(value));
	}

	function formatMs(value: number | null): string {
		if (value === null) return '—';
		return `${formatMsNum(value)} ms`;
	}

	function formatPercent(value: number | null): string {
		if (value === null) return '—';
		if (value === 0) return '0%';
		if (value >= 10) return `${Math.round(value)}%`;
		return `${value.toFixed(1)}%`;
	}

	function targetLabel(targetId: string): string {
		const raw =
			smokepingStore.targetById.get(targetId)?.menu ?? targetId.split('.').pop() ?? targetId;
		return resolveTargetLabel(targetId, raw, i18n.locale);
	}

	function sourceMeta(sourceId: string): { name: string; color: string | null } {
		const s = smokepingStore.sourceById.get(sourceId);
		return {
			name: resolveSourceLabel(s ?? sourceId, i18n.locale),
			color: s?.color ?? null
		};
	}

	function sourceBadgeStyle(color: string | null): string {
		if (!color) {
			return 'color: var(--text-secondary); background-color: var(--bg-tertiary);';
		}
		return `color: color-mix(in srgb, ${color} 38%, var(--text-primary)); background-color: color-mix(in srgb, ${color} 12%, var(--bg-tertiary));`;
	}

	function sampleCellClass(sample: SmokepingSample | undefined): string {
		if (!sample || !sample.available || sample.stale) {
			return 'text-ink-muted';
		}
		const loss = sample.lossPercent ?? 0;
		if (loss >= 50) return 'bg-status-error-bg/70 text-status-error';
		if (loss > 0) return 'bg-status-warn-bg/60 text-status-warn';
		return 'text-ink';
	}

	function sampleTooltip(sample: SmokepingSample | undefined, sourceName: string): string {
		if (!sample) return `${sourceName}: ${t('home.noProbeConfigured')}`;
		if (!sample.available) return `${sourceName}: ${t('home.unavailable')}`;
		const validPings = sample.pingsMs.filter((v): v is number => v !== null);
		const min = validPings.length > 0 ? Math.min(...validPings) : null;
		const max = validPings.length > 0 ? Math.max(...validPings) : null;
		const parts = [
			`${sourceName}`,
			`med ${formatMs(sample.medianMs)}`,
			min !== null && max !== null ? `range ${formatMs(min)}–${formatMs(max)}` : null,
			`loss ${formatPercent(sample.lossPercent)}`,
			`${t('home.sampleUpdatedAt')}: ${formatHktDateTime(sample.updatedAt, { seconds: true })}`,
			sample.stale ? t('home.stale') : null
		].filter(Boolean);
		return parts.join(' / ');
	}

	const probeTabItems = $derived<TabItem[]>([
		{ id: '__all__', label: t('common.allProbes'), count: smokepingStore.probeSources.length },
		...smokepingStore.probeSources.map((s) => ({
			id: s.id,
			label: resolveSourceLabel(s, i18n.locale)
		}))
	]);

	function rankingBadgeClass(metric: SmokepingChartDef['metric'], value: number): string {
		if (metric === 'loss' && value >= 50) return 'bg-status-error-bg/70 text-status-error';
		if (metric === 'loss' && value > 0) return 'bg-status-warn-bg/60 text-status-warn';
		return 'bg-surface-tertiary text-ink-secondary';
	}
</script>

<div class="mx-auto {preferences.containerClass} space-y-7 pb-10">
	{#if loadError && !isReady}
		<div
			class="flex items-center justify-between rounded-md border border-line bg-status-error-bg/40 px-4 py-3 text-[13px]"
		>
			<span class="text-status-error">{loadError}</span>
			<button
				type="button"
				onclick={() => {
					smokepingStore.loadManifest();
					smokepingStore.loadSummary();
				}}
				class="inline-flex items-center gap-1.5 rounded border border-line bg-surface px-2.5 py-1 text-xs text-ink hover:bg-surface-hover"
			>
				<Reload class="size-3" />
				{t('common.retry')}
			</button>
		</div>
	{:else}
		<!-- KPI overview -->
		<section aria-label="Overview metrics">
			<Skeleton
				id="home-kpi"
				data={isLoading ? null : kpiData}
				sample={SAMPLE_KPI}
				label="Loading overview metrics"
			>
				{#snippet children(kpi: KpiData)}
					<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
						<div class="rounded-md border border-line-subtle bg-surface-secondary/50 p-3.5">
							<p class="text-[11px] font-medium tracking-wide text-ink-muted uppercase">
								{t('home.kpiTargets')}
							</p>
							<p class="mt-1.5 text-2xl font-semibold text-ink tabular-nums">{kpi.targetCount}</p>
						</div>

						<div class="rounded-md border border-line-subtle bg-surface-secondary/50 p-3.5">
							<p class="text-[11px] font-medium tracking-wide text-ink-muted uppercase">
								{t('home.kpiActiveChecks')}
							</p>
							<p class="mt-1.5 text-2xl font-semibold text-ink tabular-nums">
								{kpi.activeProbes}<span class="text-sm font-normal text-ink-muted">
									/{kpi.totalProbes}
								</span>
							</p>
						</div>

						<div class="rounded-md border border-line-subtle bg-surface-secondary/50 p-3.5">
							<p class="text-[11px] font-medium tracking-wide text-ink-muted uppercase">
								{t('home.kpiMedianRtt')}
							</p>
							<p class="mt-1.5 text-2xl font-semibold text-ink tabular-nums">
								{#if kpi.globalMedianMs !== null}
									{formatMsNum(kpi.globalMedianMs)}<span
										class="ml-1 text-xs font-normal text-ink-muted"
									>
										ms
									</span>
								{:else}
									—
								{/if}
							</p>
						</div>

						<div class="rounded-md border border-line-subtle bg-surface-secondary/50 p-3.5">
							<p class="text-[11px] font-medium tracking-wide text-ink-muted uppercase">
								{t('home.kpiLossAlerts')}
							</p>
							<p class="mt-1.5 text-2xl font-semibold text-ink tabular-nums">
								{kpi.lossAlertCount}
							</p>
						</div>
					</div>
				{/snippet}
			</Skeleton>
		</section>

		<!-- Notion-style probe view tab bar -->
		{#if smokepingStore.probeSources.length > 0}
			<Tabs
				items={probeTabItems}
				value={selectedSourceId ?? '__all__'}
				onChange={setSelectedSource}
				ariaLabel="Probe location filter"
			/>
		{/if}

		<!-- Rankings -->
		<section class="space-y-3" aria-label={t('home.rankings')}>
			<div class="flex items-center justify-between">
				<h2 class="text-xs font-medium tracking-wide text-ink-muted uppercase">
					{t('home.rankings')}
				</h2>
			</div>

			<Skeleton
				id="home-rankings"
				data={isLoading ? null : rankingsData}
				sample={SAMPLE_RANKINGS}
				label="Loading top charts"
			>
				{#snippet children(cards: RankingCardData[])}
					<div class="grid grid-cols-1 gap-3 md:grid-cols-2">
						{#each cards as card (card.def.id)}
							<div
								class="rounded-md border border-line-subtle bg-surface-secondary/40 px-3.5 pt-1.5 pb-3"
							>
								<div class="mb-2 flex items-center justify-between gap-2">
									<h3
										class="inline-flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-ink"
									>
										<ChartMetricIcon chartId={card.def.id} />
										<span class="truncate">
											{resolveChartLabel(
												card.def.id,
												card.def.title ?? card.def.menu ?? card.def.id,
												i18n.locale
											)}
										</span>
									</h3>
									<Tooltip text={t('common.expand')} side="top">
										{#snippet trigger({ props })}
											<button
												{...props}
												type="button"
												onclick={() => openRankingPeek(card)}
												aria-label="{t('common.expand')} {card.def.title ?? card.def.id}"
												class="-mr-1.5 flex size-6 shrink-0 items-center justify-center rounded text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
											>
												<ExpandIcon class="size-3.5" />
											</button>
										{/snippet}
									</Tooltip>
								</div>

								{#if card.entries.length === 0}
									<p class="py-3 text-center text-xs text-ink-muted">{t('common.noEntries')}</p>
								{:else}
									<ul class="space-y-1">
										{#each card.entries as entry (`${card.def.id}-${entry.target}-${entry.source}`)}
											{@const src = sourceMeta(entry.source)}
											<li
												class="group/row flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-surface-hover"
											>
												<div class="relative flex min-w-0 flex-1 items-center">
													<a
														href={targetHref(entry.target, { source: entry.source })}
														class="flex min-w-0 flex-1 items-center text-ink hover:underline md:group-hover/row:pr-14"
													>
														<TargetLabel text={targetLabel(entry.target)} class="min-w-0 flex-1" />
													</a>
													<SidePeekButton targetId={entry.target} source={entry.source} />
												</div>
												<a
													href={targetHref(entry.target, { source: entry.source })}
													class="flex shrink-0 items-center gap-2"
												>
													<span
														style={sourceBadgeStyle(src.color)}
														class="inline-flex items-center rounded-sm px-1.5 py-0.5 text-[11px] leading-none"
													>
														{src.name}
													</span>
													<span
														class="rounded-sm px-1.5 py-0.5 text-right text-[11px] font-medium tabular-nums {rankingBadgeClass(
															card.def.metric,
															entry.value
														)}"
													>
														{#if card.def.unit === 'ms'}
															{formatMsNum(entry.value)}<span
																class="ml-0.5 text-[10px] font-normal opacity-75"
															>
																ms
															</span>
														{:else}
															{formatPercent(entry.value)}
														{/if}
													</span>
												</a>
											</li>
										{/each}
									</ul>
								{/if}
							</div>
						{/each}
					</div>
				{/snippet}
			</Skeleton>
		</section>

		<!-- Live Latency Matrix -->
		<section class="space-y-4" aria-label={t('home.liveLatencyMatrix')}>
			<div class="flex items-center justify-between">
				<h2 class="text-xs font-medium tracking-wide text-ink-muted uppercase">
					{t('home.liveLatencyMatrix')}
				</h2>
			</div>

			<Skeleton
				id="home-matrix"
				data={isLoading ? null : matrixData}
				sample={SAMPLE_MATRIX}
				label="Loading live latency matrix"
			>
				{#snippet children(matrix: MatrixData)}
					<div class="space-y-5">
						{#each matrix.groups as group (group.id)}
							<div class="overflow-hidden rounded-md border border-line-subtle">
								<div
									class="flex items-center justify-between border-b border-line-subtle bg-surface-secondary/70 px-3.5 py-1.5"
								>
									<h3 class="min-w-0 text-xs font-medium text-ink">
										<TargetLabel text={resolveGroupLabel(group.id, group.label, i18n.locale)} />
									</h3>
									<Tooltip text={t('common.expand')} side="top">
										{#snippet trigger({ props })}
											<button
												{...props}
												type="button"
												onclick={() => openGroupPeek(group)}
												aria-label="{t('common.expand')} {group.label}"
												class="-mr-1.5 flex size-6 shrink-0 items-center justify-center rounded text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
											>
												<ExpandIcon class="size-3.5" />
											</button>
										{/snippet}
									</Tooltip>
								</div>

								<div class="overflow-x-auto">
									<table class="w-full border-collapse text-xs">
										<thead>
											<tr class="border-b border-line-subtle text-[11px] text-ink-muted">
												<th
													class="sticky left-0 z-10 bg-surface px-3.5 py-2 text-left font-medium md:w-64"
												>
													{t('common.target')}
												</th>
												{#each matrix.sources as src (src.id)}
													<th class="px-2.5 py-2 text-right font-medium whitespace-nowrap">
														{resolveSourceLabel(src, i18n.locale)}
													</th>
												{/each}
											</tr>
										</thead>
										<tbody class="divide-y divide-line-subtle">
											{#each group.items as item (item.id)}
												<tr class="group/row transition-colors hover:bg-surface-secondary">
													<td
														class="sticky left-0 z-10 max-w-44 bg-surface px-3.5 py-2 transition-colors group-hover/row:bg-surface-secondary sm:max-w-64 md:w-64"
													>
														{#if item.targetId}
															{@const tid = item.targetId}
															<div class="relative flex items-center">
																<a
																	href={targetHref(tid, { source: selectedSourceId })}
																	class="flex min-w-0 flex-1 items-center text-left text-ink hover:underline md:group-hover/row:pr-14"
																>
																	<TargetLabel
																		text={resolveTargetLabel(tid, item.label, i18n.locale)}
																	/>
																</a>
																<SidePeekButton targetId={tid} source={selectedSourceId} />
															</div>
														{:else}
															<TargetLabel text={item.label} class="w-full text-ink" />
														{/if}
													</td>
													{#each matrix.sources as src (src.id)}
														{@const sample = item.targetId
															? smokepingStore.sampleMap.get(`${item.targetId}::${src.id}`)
															: undefined}
														<td class="px-2 py-1.5 text-right whitespace-nowrap">
															<span
																title={sampleTooltip(sample, resolveSourceLabel(src, i18n.locale))}
																class="inline-flex items-center justify-end gap-1 rounded-sm px-1.5 py-0.5 tabular-nums {sampleCellClass(
																	sample
																)}"
															>
																{#if !sample || !sample.available}
																	<span>—</span>
																{:else if (sample.lossPercent ?? 0) >= 100}
																	<span>
																		{t(getProbeTerms(item.probe).fullLossKey, { pct: 100 })}
																	</span>
																{:else}
																	<span>
																		{#if sample.medianMs !== null}
																			{formatMsNum(sample.medianMs)}<span
																				class="ml-0.5 text-[10px] text-ink-muted"
																			>
																				ms
																			</span>
																		{:else}
																			—
																		{/if}
																	</span>
																	{#if (sample.lossPercent ?? 0) > 0}
																		<span class="text-[10px] opacity-85">
																			({formatPercent(sample.lossPercent)})
																		</span>
																	{/if}
																{/if}
																{#if sample?.available && sample.stale}
																	<span class="text-[10px] text-status-warn">
																		{t('home.stale')}
																	</span>
																{/if}
															</span>
														</td>
													{/each}
												</tr>
											{/each}
										</tbody>
									</table>
								</div>
							</div>
						{/each}
					</div>
				{/snippet}
			</Skeleton>
		</section>
	{/if}
</div>

<!-- Notion Center Peek Dialog: master list + live chart preview -->
{#if peekModal}
	<Dialog
		bind:open={peekOpen}
		title={peekModal.kind === 'ranking'
			? resolveChartLabel(
					peekModal.card.def.id,
					peekModal.card.def.title ?? peekModal.card.def.menu ?? peekModal.card.def.id,
					i18n.locale
				)
			: resolveGroupLabel(peekModal.group.id, peekModal.group.label, i18n.locale)}
		subtitle={peekModal.kind === 'ranking'
			? `Top ${peekModal.card.def.limit} / ${peekModal.card.def.unit}`
			: t('common.targetsCount', { count: peekModal.group.items.length })}
		fullPageHref={peekTargetId
			? targetHref(peekTargetId, { source: peekActiveSource, range: peekActiveRange })
			: peekModal.kind === 'ranking'
				? chartHref(peekModal.card.def.id, { source: selectedSourceId })
				: groupHref(peekModal.group.id, { source: selectedSourceId })}
		size="xl"
		flush
	>
		<div class="grid max-h-[calc(82svh-2.25rem)] grid-cols-1 md:grid-cols-[248px_minmax(0,1fr)]">
			<!-- Left selector list -->
			<div
				class="sidebar-scroll max-h-56 space-y-0.5 overflow-y-auto border-b border-line-subtle p-2.5 md:max-h-none md:border-r md:border-b-0"
			>
				{#if peekModal.kind === 'ranking'}
					{@const card = peekModal.card}
					{#if card.entries.length === 0}
						<p class="py-6 text-center text-xs text-ink-muted">{t('common.noEntries')}</p>
					{:else}
						{#each card.entries as entry (`peek-${card.def.id}-${entry.target}-${entry.source}`)}
							{@const active = peekTargetId === entry.target && peekInitialSource === entry.source}
							{@const src = sourceMeta(entry.source)}
							<button
								type="button"
								onclick={() => {
									peekTargetId = entry.target;
									peekInitialSource = entry.source;
								}}
								class="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors {active
									? 'bg-surface-active font-medium text-ink'
									: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
							>
								<span class="min-w-0 flex-1">
									<TargetLabel text={targetLabel(entry.target)} class="w-full" />
									<span class="block truncate text-[10px] text-ink-muted">{src.name}</span>
								</span>
								<span
									class="shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] font-medium tabular-nums {rankingBadgeClass(
										card.def.metric,
										entry.value
									)}"
								>
									{#if card.def.unit === 'ms'}
										{formatMsNum(entry.value)}<span
											class="ml-0.5 text-[10px] font-normal opacity-75"
										>
											ms
										</span>
									{:else}
										{formatPercent(entry.value)}
									{/if}
								</span>
							</button>
						{/each}
					{/if}
				{:else}
					{@const group = peekModal.group}
					{#each group.items as item (`peek-${item.id}`)}
						{@const active = peekTargetId === item.targetId}
						{@const previewSrcId = selectedSourceId ?? visibleSources[0]?.id}
						{@const sample =
							item.targetId && previewSrcId
								? smokepingStore.sampleMap.get(`${item.targetId}::${previewSrcId}`)
								: undefined}
						<button
							type="button"
							onclick={() => {
								if (item.targetId) {
									peekTargetId = item.targetId;
									peekInitialSource = selectedSourceId;
								}
							}}
							class="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors {active
								? 'bg-surface-active font-medium text-ink'
								: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
						>
							<TargetLabel text={item.label} class="min-w-0 flex-1" />
							{#if sample && sample.available}
								<span
									class="shrink-0 text-[11px] tabular-nums {(sample.lossPercent ?? 0) >= 50
										? 'text-status-error'
										: (sample.lossPercent ?? 0) > 0
											? 'text-status-warn'
											: 'text-ink-muted'}"
								>
									{#if (sample.lossPercent ?? 0) >= 100}
										100%
									{:else if sample.medianMs !== null}
										{formatMsNum(sample.medianMs)} ms
									{:else}
										—
									{/if}
								</span>
							{/if}
						</button>
					{/each}
				{/if}
			</div>

			<!-- Right live uPlot chart preview -->
			<div class="sidebar-scroll min-w-0 overflow-y-auto p-4">
				{#if peekTargetId}
					<ChartPreview
						targetId={peekTargetId}
						initialSource={peekInitialSource}
						onMetaChange={({ source, range }: { source: string; range: string }) => {
							peekActiveSource = source;
							peekActiveRange = range;
						}}
					/>
				{:else}
					<div
						class="flex h-[320px] items-center justify-center rounded border border-line-subtle text-xs text-ink-muted"
					>
						{t('home.selectTargetPreview')}
					</div>
				{/if}
			</div>
		</div>
	</Dialog>
{/if}
