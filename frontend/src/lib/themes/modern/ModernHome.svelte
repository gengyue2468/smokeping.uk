<script lang="ts">
	import type { Component } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Skeleton } from 'skullet/svelte';
	import { Reload } from 'svelte-radix';
	import Icon from '#lib/components/Icon.svelte';
	import SidePeekButton from '#lib/components/SidePeekButton.svelte';
	import Tabs, { type TabItem } from '#lib/ui/tabs/Tabs.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import Tooltip from '#lib/ui/tooltip/Tooltip.svelte';
	import {
		chartHref,
		getProbeTerms,
		groupHref,
		i18n,
		preferences,
		resolveChartLabel,
		resolveGroupLabel,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingStore,
		t,
		targetHref,
		type SidebarGroup,
		type SmokepingSource
	} from '#lib';
	import { formatMs, formatMsNum, formatPercent, sourceBadgeStyle } from '#lib/utils/ui.js';
	import {
		SAMPLE_KPI,
		SAMPLE_MATRIX,
		SAMPLE_RANKINGS,
		computeHomeKpi,
		computeRankings,
		rankingBadgeClass,
		sampleCellClass,
		sampleTooltip,
		type KpiData,
		type MatrixData,
		type RankingCardData
	} from './home-data.js';

	const selectedSourceId = $derived(page.url.searchParams.get('source'));

	type PeekModal =
		{ kind: 'ranking'; card: RankingCardData } | { kind: 'group'; group: SidebarGroup } | null;

	let peekModal = $state<PeekModal>(null);
	let peekOpen = $state(false);
	let peekTargetId = $state<string | null>(null);
	let peekInitialSource = $state<string | null>(null);
	let peekActiveSource = $state<string | null>(null);
	let peekActiveRange = $state<string>('3h');
	let DialogComp = $state<Component<any> | null>(null);
	let ChartPreviewComp = $state<Component<{
		targetId: string;
		initialSource?: string | null;
		onMetaChange?: (meta: { source: string; range: string }) => void;
	}> | null>(null);

	$effect(() => {
		if (!peekModal) return;
		if (!DialogComp) {
			void import('#lib/ui/dialog/Dialog.svelte').then((m) => {
				DialogComp = m.default;
			});
		}
		if (!ChartPreviewComp) {
			void import('#lib/components/ChartPreview.svelte').then((m) => {
				ChartPreviewComp = m.default;
			});
		}
	});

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

	const kpiData = $derived.by<KpiData | null>(() =>
		computeHomeKpi(
			smokepingStore.manifest,
			smokepingStore.summary,
			smokepingStore.navItems,
			visibleSources.length,
			selectedSourceId,
			i18n.locale
		)
	);

	const rankingsData = $derived.by<RankingCardData[] | null>(() =>
		computeRankings(smokepingStore.manifest, smokepingStore.summary, selectedSourceId)
	);

	const matrixData = $derived<MatrixData | null>(
		isReady ? { sources: visibleSources, groups: targetGroups } : null
	);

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

	const probeTabItems = $derived<TabItem[]>([
		{ id: '__all__', label: t('common.allProbes'), count: smokepingStore.probeSources.length },
		...smokepingStore.probeSources.map((s) => ({
			id: s.id,
			label: resolveSourceLabel(s, i18n.locale)
		}))
	]);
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
										<Icon metric={card.def.id} />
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
												<Icon name="expand" class="size-3.5" />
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
														class="inline-flex items-center rounded-sm px-1.5 py-0.5 text-[11px] leading-none whitespace-nowrap"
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
												<Icon name="expand" class="size-3.5" />
											</button>
										{/snippet}
									</Tooltip>
								</div>

								<div class="sidebar-scroll overflow-x-auto overscroll-x-contain">
									<table class="w-full border-collapse text-xs">
										<thead>
											<tr class="border-b border-line-subtle text-[11px] text-ink-muted">
												<th
													class="px-3.5 py-2 text-left font-medium whitespace-nowrap md:sticky md:left-0 md:z-10 md:bg-surface"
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
														class="bg-surface px-3.5 py-2 whitespace-nowrap transition-colors group-hover/row:bg-surface-secondary md:sticky md:left-0 md:z-10"
													>
														{#if item.targetId}
															{@const tid = item.targetId}
															<div class="relative flex items-center">
																<a
																	href={targetHref(tid, { source: selectedSourceId })}
																	class="flex flex-1 items-center text-left whitespace-nowrap text-ink hover:underline"
																>
																	<TargetLabel
																		text={resolveTargetLabel(tid, item.label, i18n.locale)}
																		truncate={false}
																	/>
																</a>
																<SidePeekButton targetId={tid} source={selectedSourceId} />
															</div>
														{:else}
															<TargetLabel text={item.label} truncate={false} class="text-ink" />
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
{#if peekModal && DialogComp}
	<DialogComp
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
		labels={{
			openAsFullPage: t('common.openAsFullPage'),
			openInNewTab: t('common.openInNewTab'),
			copyLink: t('common.copyLink'),
			copied: t('common.copied'),
			toastCopied: t('toast.linkCopied'),
			toastCopyFailed: t('toast.copyFailed'),
			close: t('common.close')
		}}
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
				{#if peekTargetId && ChartPreviewComp}
					<ChartPreviewComp
						targetId={peekTargetId}
						initialSource={peekInitialSource}
						onMetaChange={({ source, range }: { source: string; range: string }) => {
							peekActiveSource = source;
							peekActiveRange = range;
						}}
					/>
				{:else if !peekTargetId}
					<div
						class="flex h-[320px] items-center justify-center rounded border border-line-subtle text-xs text-ink-muted"
					>
						{t('home.selectTargetPreview')}
					</div>
				{/if}
			</div>
		</div>
	</DialogComp>
{/if}
