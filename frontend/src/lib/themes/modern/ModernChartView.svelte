<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SkeletonBox } from 'skullet/svelte';
	import ChartMetricIcon from '#lib/components/ChartMetricIcon.svelte';
	import RankingChartCard from '#lib/components/RankingChartCard.svelte';
	import Tabs, { type TabItem } from '#lib/components/Tabs.svelte';
	import {
		appState,
		appStore,
		chartHref,
		compareChartIds,
		i18n,
		preferences,
		resolveChartLabel,
		resolveSourceLabel,
		siteConfig,
		smokepingStore,
		t,
		type SmokepingChartDef,
		type SmokepingChartEntry,
		type SmokepingRange
	} from '#lib';

	const RANGES: Array<{ id: SmokepingRange; label: string }> = [
		{ id: '3h', label: '3h' },
		{ id: '10h', label: '10h' },
		{ id: '30h', label: '30h' },
		{ id: '10d', label: '10d' },
		{ id: '360d', label: '360d' }
	];

	const selectedRange = $derived<SmokepingRange>(appState.state.preferredRange);
	let yScale = $state<'zero' | 'auto'>('zero');

	const chartId = $derived(decodeURIComponent(page.params.id ?? 'loss'));
	const selectedSourceId = $derived(page.url.searchParams.get('source'));

	$effect(() => {
		const id = chartId;
		const source = selectedSourceId;
		const range = selectedRange;
		return smokepingStore.registerHistoryPlan((_manifest, summary) =>
			(summary.charts[id] ?? [])
				.filter((entry) => !source || entry.source === source)
				.map((entry) => ({ target: entry.target, sources: [entry.source], range }))
		);
	});

	const chartDefs = $derived.by<SmokepingChartDef[]>(() => {
		const defs = smokepingStore.manifest?.presentation.charts ?? [];
		return [...defs].sort((a, b) => compareChartIds(a.id, b.id));
	});

	const currentDef = $derived(chartDefs.find((c) => c.id === chartId) ?? null);
	const currentTitle = $derived(
		resolveChartLabel(chartId, currentDef?.title ?? currentDef?.menu ?? chartId, i18n.locale)
	);

	const chartTabItems = $derived<TabItem[]>(
		chartDefs.map((c) => ({
			id: c.id,
			label: resolveChartLabel(c.id, c.menu ?? c.title ?? c.id, i18n.locale)
		}))
	);

	const probeTabItems = $derived<TabItem[]>([
		{ id: '__all__', label: t('common.allProbes'), count: smokepingStore.probeSources.length },
		...smokepingStore.probeSources.map((s) => ({
			id: s.id,
			label: resolveSourceLabel(s, i18n.locale)
		}))
	]);

	const entries = $derived.by<SmokepingChartEntry[] | null>(() => {
		if (!smokepingStore.summary) return null;
		const list = smokepingStore.summary.charts[chartId] ?? [];
		return selectedSourceId ? list.filter((e) => e.source === selectedSourceId) : list;
	});

	function setSource(id: string) {
		void goto(chartHref(chartId, { source: id === '__all__' ? null : id }), { replace: true });
	}
</script>

<div class="mx-auto {preferences.containerClass} space-y-5 pb-10">
	<section class="flex flex-wrap items-baseline justify-between gap-2">
		<h1 class="inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-ink">
			<ChartMetricIcon {chartId} class="size-4" />
			<span>{currentTitle}</span>
		</h1>
		<div class="flex items-center gap-3">
			{#if currentDef}
				<span class="text-xs text-ink-muted">Top {currentDef.limit} / {currentDef.unit}</span>
			{/if}

			<div
				role="group"
				aria-label={t('chart.yScaleLabel')}
				class="inline-flex items-center rounded border border-line-subtle bg-surface p-0.5"
			>
				<button
					type="button"
					onclick={() => (yScale = 'zero')}
					aria-pressed={yScale === 'zero'}
					class="rounded-xs px-1.5 py-0.5 text-[11px] leading-none transition-colors {yScale ===
					'zero'
						? 'bg-accent-soft font-medium text-accent'
						: 'text-ink-muted hover:text-ink'}"
				>
					{t('chart.yScaleZero')}
				</button>
				<button
					type="button"
					onclick={() => (yScale = 'auto')}
					aria-pressed={yScale === 'auto'}
					class="rounded-xs px-1.5 py-0.5 text-[11px] leading-none transition-colors {yScale ===
					'auto'
						? 'bg-accent-soft font-medium text-accent'
						: 'text-ink-muted hover:text-ink'}"
				>
					{t('chart.yScaleAuto')}
				</button>
			</div>
		</div>
	</section>

	{#if smokepingStore.loadingManifest && !smokepingStore.manifest}
		<div class="space-y-2 border-b border-line-subtle pb-2">
			<div class="flex items-center justify-between gap-4">
				<div class="flex items-center gap-2">
					{#each [0, 1, 2, 3, 4] as idx (idx)}
						<SkeletonBox width="64px" height="22px" radius="4px" />
					{/each}
				</div>
				<div class="hidden items-center gap-1.5 sm:flex">
					{#each [0, 1, 2, 3] as idx (idx)}
						<SkeletonBox width="52px" height="22px" radius="4px" />
					{/each}
				</div>
			</div>
		</div>
	{:else if chartTabItems.length > 0 || smokepingStore.probeSources.length > 0}
		<div class="space-y-2">
			<div
				class="flex flex-col gap-1.5 border-b border-line-subtle sm:flex-row sm:items-center sm:justify-between sm:gap-4"
			>
				{#if smokepingStore.probeSources.length > 0}
					<Tabs
						items={probeTabItems}
						value={selectedSourceId ?? '__all__'}
						onChange={setSource}
						ariaLabel="Probe filter"
						bordered={false}
					/>
				{/if}

				{#if chartTabItems.length > 0}
					<Tabs
						items={chartTabItems}
						value={chartId}
						onChange={(id: string) => void goto(chartHref(id, { source: selectedSourceId }))}
						ariaLabel="Chart ranking"
						bordered={false}
						compact
					/>
				{/if}
			</div>

			<div class="flex items-center justify-between gap-2">
				<Tabs
					items={RANGES}
					value={selectedRange}
					onChange={(id: string) => appStore.getState().setPreferredRange(id as SmokepingRange)}
					ariaLabel="Time range"
					bordered={false}
					compact
				/>
				<span class="hidden text-[11px] text-ink-muted sm:inline">{t('chart.dragHint')}</span>
			</div>
		</div>
	{/if}

	{#if entries === null}
		<div class="space-y-4">
			{#each [0, 1, 2] as idx (idx)}
				<div class="overflow-hidden rounded-md border border-line-subtle bg-surface-secondary/25">
					<div class="flex items-center justify-between border-b border-line-subtle px-3.5 py-2.5">
						<SkeletonBox width="180px" height="14px" radius="4px" />
						<SkeletonBox width="56px" height="14px" radius="4px" />
					</div>
					<div class="p-3">
						<SkeletonBox width="100%" height="220px" radius="4px" />
					</div>
				</div>
			{/each}
		</div>
	{:else if entries.length === 0}
		<div
			class="rounded-md border border-line-subtle bg-surface-secondary/30 py-10 text-center text-xs text-ink-muted"
		>
			{t('charts.emptyForFilter')}
		</div>
	{:else}
		<div class="space-y-4">
			{#each entries as entry, index (`${chartId}-${entry.target}-${entry.source}`)}
				<RankingChartCard
					rank={index + 1}
					{entry}
					chartDef={currentDef}
					range={selectedRange}
					{yScale}
				/>
			{/each}
		</div>
	{/if}
</div>
