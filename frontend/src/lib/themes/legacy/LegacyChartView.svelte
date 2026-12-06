<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import LegacyRangeChart from '#lib/themes/legacy/LegacyRangeChart.svelte';
	import {
		appState,
		appStore,
		chartHref,
		compareChartIds,
		i18n,
		resolveChartLabel,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingStore,
		stripLabelPrefix,
		t,
		targetHref,
		type SmokepingChartDef,
		type SmokepingChartEntry,
		type SmokepingRange,
		type SmokepingSource
	} from '#lib';

	const RANGES: SmokepingRange[] = ['3h', '10h', '30h', '10d', '360d'];

	const selectedRange = $derived<SmokepingRange>(appState.state.preferredRange);
	let yScale = $state<'zero' | 'auto'>('zero');

	const chartId = $derived(decodeURIComponent(page.params.id ?? 'loss'));
	const selectedSourceId = $derived(page.url.searchParams.get('source'));

	const chartDefs = $derived.by<SmokepingChartDef[]>(() =>
		[...(smokepingStore.manifest?.presentation.charts ?? [])].sort((a, b) =>
			compareChartIds(a.id, b.id)
		)
	);

	const currentDef = $derived(chartDefs.find((c) => c.id === chartId) ?? null);
	const currentTitle = $derived(
		resolveChartLabel(chartId, currentDef?.title ?? currentDef?.menu ?? chartId, i18n.locale)
	);

	const entries = $derived.by<SmokepingChartEntry[]>(() => {
		if (!smokepingStore.summary) return [];
		const list = smokepingStore.summary.charts[chartId] ?? [];
		return selectedSourceId ? list.filter((e) => e.source === selectedSourceId) : list;
	});

	function setSource(id: string | null) {
		void goto(chartHref(chartId, { source: id }), { replaceState: true, noScroll: true });
	}

	function fmtVal(entry: SmokepingChartEntry): string {
		if (currentDef?.unit === 'percent') {
			return entry.value === 0
				? '0%'
				: entry.value >= 10
					? `${Math.round(entry.value)}%`
					: `${entry.value.toFixed(1)}%`;
		}
		if (entry.value < 10) return `${entry.value.toFixed(2)} ms`;
		if (entry.value < 100) return `${entry.value.toFixed(1)} ms`;
		return `${Math.round(entry.value)} ms`;
	}
</script>

<div class="max-w-5xl space-y-4">
	<div class="flex flex-wrap items-baseline justify-between gap-2 pb-1">
		<h1>{currentTitle}</h1>
		{#if currentDef}
			<span class="text-xs text-[var(--legacy-muted)]">
				Top {currentDef.limit} / {currentDef.unit}
			</span>
		{/if}
	</div>

	<div class="legacy-panel space-y-1.5 px-2.5 py-2 text-xs">
		{#if chartDefs.length > 1}
			<div class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
				<span class="mr-1 font-semibold text-[var(--legacy-muted)]">{t('legacy.topCharts')}:</span>
				{#each chartDefs as def (def.id)}
					<a
						href={chartHref(def.id, { source: selectedSourceId })}
						class={def.id === chartId
							? 'font-bold text-[var(--legacy-text)] underline'
							: 'legacy-link'}
					>
						[{resolveChartLabel(def.id, def.menu ?? def.title ?? def.id, i18n.locale)}]
					</a>
				{/each}
			</div>
		{/if}

		{#if smokepingStore.probeSources.length > 0}
			<div class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
				<span class="mr-1 font-semibold text-[var(--legacy-muted)]">{t('common.probe')}:</span>
				<button
					type="button"
					onclick={() => setSource(null)}
					class="cursor-pointer {!selectedSourceId
						? 'font-bold text-[var(--legacy-text)] underline'
						: 'legacy-link'}"
				>
					[{t('common.allProbes')}]
				</button>
				{#each smokepingStore.probeSources as src (src.id)}
					<button
						type="button"
						onclick={() => setSource(src.id)}
						class="cursor-pointer {selectedSourceId === src.id
							? 'font-bold text-[var(--legacy-text)] underline'
							: 'legacy-link'}"
					>
						[{resolveSourceLabel(src, i18n.locale)}]
					</button>
				{/each}
			</div>
		{/if}

		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
				<span class="mr-1 font-semibold text-[var(--legacy-muted)]">{t('chart.hoverRange')}:</span>
				{#each RANGES as r (r)}
					<button
						type="button"
						onclick={() => appStore.getState().setPreferredRange(r)}
						class="cursor-pointer {selectedRange === r
							? 'font-bold text-[var(--legacy-text)] underline'
							: 'legacy-link'}"
					>
						[{r}]
					</button>
				{/each}
			</div>

			<div class="text-[11px] text-[var(--legacy-muted)]">
				{t('chart.yScaleLabel')}: [
				<button
					type="button"
					onclick={() => (yScale = 'zero')}
					class="cursor-pointer {yScale === 'zero'
						? 'font-bold text-[var(--legacy-text)]'
						: 'legacy-link'}"
				>
					{t('chart.yScaleZero')}
				</button>
				|
				<button
					type="button"
					onclick={() => (yScale = 'auto')}
					class="cursor-pointer {yScale === 'auto'
						? 'font-bold text-[var(--legacy-text)]'
						: 'legacy-link'}"
				>
					{t('chart.yScaleAuto')}
				</button>
				]
			</div>
		</div>
	</div>

	{#if entries.length === 0}
		<p class="legacy-panel px-3 py-6 text-center text-xs text-[var(--legacy-muted)]">
			{t('charts.emptyForFilter')}
		</p>
	{:else}
		<div class="space-y-4">
			{#each entries as entry, idx (`${chartId}-${entry.target}-${entry.source}`)}
				{@const targetMeta = smokepingStore.targetById.get(entry.target)}
				{@const srcMeta = smokepingStore.sourceById.get(entry.source) ?? null}
				{@const chartSources: SmokepingSource[] = srcMeta ? [srcMeta] : []}
				{@const label = stripLabelPrefix(
					resolveTargetLabel(
						entry.target,
						targetMeta?.title ?? targetMeta?.menu ?? entry.target,
						i18n.locale
					)
				)}
				{@const srcName = resolveSourceLabel(srcMeta ?? entry.source, i18n.locale)}
				<LegacyRangeChart
					targetId={entry.target}
					sources={chartSources}
					sourceIds={[entry.source]}
					range={selectedRange}
					heading={`#${idx + 1} ${label} — ${srcName} (${fmtVal(entry)})`}
					headingHref={targetHref(entry.target, { source: entry.source, range: selectedRange })}
					probe={targetMeta?.probe}
					height={210}
					{yScale}
				/>
			{/each}
		</div>
	{/if}
</div>
