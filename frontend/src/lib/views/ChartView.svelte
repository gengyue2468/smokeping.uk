<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import LoadingIndicator from '#lib/components/LoadingIndicator.svelte';
	import RankingChartCard from '#lib/components/RankingChartCard.svelte';
	import UpdatedAt from '#lib/components/UpdatedAt.svelte';
	import Tabs from '#lib/ui/tabs/Tabs.svelte';
	import type { TabItem } from '#lib/ui/tabs/tabs.js';
	import {
		appState,
		appStore,
		chartHref,
		compareChartIds,
		i18n,
		resolveChartLabel,
		resolveSourceLabel,
		smokepingStore,
		t,
		type SmokepingChartDef,
		type SmokepingChartEntry,
		type SmokepingRange
	} from '#lib';
	import { SMOKEPING_RANGES as RANGES, type YScale } from '#lib/utils/ui.js';

	const yScale = $derived<YScale>(appState.state.preferredYScale);
	const chartId = $derived(decodeURIComponent(page.params.id ?? 'loss'));
	const selectedSourceId = $derived(page.url.searchParams.get('source'));
	const selectedRange = $derived<SmokepingRange>(appState.state.preferredRange);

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

	const rawEntries = $derived.by<SmokepingChartEntry[] | null>(() =>
		smokepingStore.summary ? (smokepingStore.summary.charts[chartId] ?? []) : null
	);

	const entries = $derived.by<SmokepingChartEntry[] | null>(() => {
		if (!rawEntries) return null;
		return selectedSourceId ? rawEntries.filter((e) => e.source === selectedSourceId) : rawEntries;
	});

	const sourceEntryCounts = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const entry of rawEntries ?? []) {
			counts.set(entry.source, (counts.get(entry.source) ?? 0) + 1);
		}
		return counts;
	});

	const probeTabItems = $derived<TabItem[]>([
		{ id: '__all__', label: t('common.allProbes'), count: rawEntries?.length ?? 0 },
		...smokepingStore.probeSources.map((s) => ({
			id: s.id,
			label: resolveSourceLabel(s, i18n.locale),
			count: sourceEntryCounts.get(s.id) ?? 0
		}))
	]);

	const activeSourceTab = $derived(
		selectedSourceId && smokepingStore.probeSources.some((s) => s.id === selectedSourceId)
			? selectedSourceId
			: '__all__'
	);

	function setSource(id: string) {
		void goto(chartHref(chartId, { source: id === '__all__' ? null : id }), {
			replace: true,
			reset: false
		});
	}

	function setRange(id: string) {
		appStore.getState().setPreferredRange(id as SmokepingRange);
	}

	function setYScale(next: YScale) {
		appStore.getState().setPreferredYScale(next);
	}
</script>

<div class="page">
	<div class="page-heading">
		<h1 class="page-title">{currentTitle}</h1>
		<UpdatedAt />
	</div>

	{#if smokepingStore.loadingManifest && !smokepingStore.manifest}
		<div class="dashboard-loading">
			<LoadingIndicator label={t('chart.loading')} />
		</div>
	{:else}
		{#if probeTabItems.length > 2}
			<div class="overview-tabs-row">
				<Tabs
					items={probeTabItems}
					value={activeSourceTab}
					onChange={setSource}
					ariaLabel={t('chart.probeFilter')}
					labels={{ scrollLeft: t('tabs.scrollLeft'), scrollRight: t('tabs.scrollRight') }}
				/>
			</div>
		{/if}

		{#if chartTabItems.length > 0}
			<div class="chart-tabs">
				<Tabs
					items={chartTabItems}
					value={chartId}
					onChange={(id: string) => void goto(chartHref(id, { source: selectedSourceId }))}
					ariaLabel={t('home.rankings')}
					bordered={false}
					labels={{ scrollLeft: t('tabs.scrollLeft'), scrollRight: t('tabs.scrollRight') }}
				/>
				<Tabs
					items={RANGES}
					value={selectedRange}
					onChange={setRange}
					ariaLabel={t('chart.timeRange')}
					bordered={false}
					compact
				/>
			</div>
		{/if}

		{#if entries === null}
			<div class="dashboard-loading">
				<LoadingIndicator label={t('chart.loading')} />
			</div>
		{:else if entries.length === 0}
			<div class="card">
				<div class="empty-state">
					<p>{t('charts.emptyForFilter')}</p>
				</div>
			</div>
		{:else}
			{#each entries as entry, index (`${chartId}-${entry.target}-${entry.source}`)}
				<RankingChartCard
					rank={index + 1}
					{entry}
					chartDef={currentDef}
					range={selectedRange}
					{yScale}
					onYScaleChange={setYScale}
				/>
			{/each}
		{/if}
	{/if}
</div>
