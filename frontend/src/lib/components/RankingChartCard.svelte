<script lang="ts">
	import LoadingIndicator from './LoadingIndicator.svelte';
	import LazySmokepingChart from './LazySmokepingChart.svelte';
	import SourceBadge from './SourceBadge.svelte';
	import TargetLabel from './TargetLabel.svelte';
	import YScaleToggle from './YScaleToggle.svelte';
	import { HistoryLoader } from '#lib/utils/history-loader.svelte.js';
	import { formatMsNum, formatPercent, type YScale } from '#lib/utils/ui.js';
	import { onceVisible } from '#lib/utils/viewport.js';
	import { resolveSourceLabel, resolveTargetLabel } from '#lib/config/index.js';
	import type {
		SmokepingChartDef,
		SmokepingChartEntry,
		SmokepingRange,
		SmokepingSource
	} from '#lib/api/smokeping.js';
	import { i18n, t } from '#lib/stores/i18n.svelte.js';
	import { smokepingStore } from '#lib/stores/smokeping.svelte.js';
	import { targetHref } from '#lib/utils/navigation.js';

	interface Props {
		rank: number;
		entry: SmokepingChartEntry;
		chartDef: SmokepingChartDef | null;
		range: SmokepingRange;
		yScale: YScale;
		onYScaleChange: (scale: YScale) => void;
	}

	let { rank, entry, chartDef, range, yScale, onYScaleChange }: Props = $props();

	let enteredViewport = $state(false);
	const chartHeight = 200;
	const loader = new HistoryLoader();
	const history = $derived(loader.history);
	const loading = $derived(loader.loading);
	const error = $derived(loader.error);
	const initialLoading = $derived(loading && !history);

	const target = $derived(smokepingStore.targetById.get(entry.target) ?? null);
	const source = $derived<SmokepingSource | null>(
		smokepingStore.sourceById.get(entry.source) ?? null
	);
	const chartSources = $derived<SmokepingSource[]>(source ? [source] : []);
	const href = $derived(targetHref(entry.target, { source: entry.source, range }));
	const targetTitle = $derived(
		resolveTargetLabel(entry.target, target?.title ?? target?.menu ?? entry.target, i18n.locale)
	);

	loader.watch(() =>
		enteredViewport
			? {
					target: entry.target,
					sources: [entry.source],
					range
				}
			: null
	);
</script>

<fieldset
	use:onceVisible={() => (enteredViewport = true)}
	class="box ranking-box"
	aria-label={targetTitle}
>
	<legend>
		<span class="ranking-box__title">
			<span class="num">#{rank}</span>
			<a {href} title={targetTitle}>
				<TargetLabel text={targetTitle} truncate={false} />
			</a>
			<SourceBadge
				label={resolveSourceLabel(source ?? entry.source, i18n.locale)}
				color={source?.color ?? null}
			/>
		</span>
		<span class="ranking-box__value num">
			{#if chartDef?.unit === 'percent'}
				{formatPercent(entry.value)}
			{:else}
				{formatMsNum(entry.value)} ms
			{/if}
		</span>
	</legend>

	<div class="chart-panel">
		{#if error}
			<div class="chart-error">
				<p>{error}</p>
				<button type="button" onclick={() => loader.reload()}>{t('common.retry')}</button>
			</div>
		{:else}
			<div class="chart-body {loading ? 'is-loading' : ''}" style="height: {chartHeight}px;">
				{#if history}
					<LazySmokepingChart
						{history}
						sources={chartSources}
						height={chartHeight}
						{yScale}
						probe={target?.probe}
					/>
				{:else if initialLoading}
					<div class="chart-empty">
						<LoadingIndicator label={t('chart.loading')} />
					</div>
				{:else}
					<div class="chart-empty">{t('chart.noData')}</div>
				{/if}
			</div>

			{#if !initialLoading}
				<div class="chart-legend">
					<div class="chart-legend__series">
						<span class="chart-legend__item">
							<span
								class="chart-legend__swatch"
								style="background-color: {source?.color ?? 'var(--muted)'};"
							></span>
							{t('metric.median')}
						</span>
					</div>
					<div class="chart-legend__controls">
						{#if loading}
							<LoadingIndicator label={t('chart.loading')} />
						{/if}
						<YScaleToggle value={yScale} onChange={onYScaleChange} />
					</div>
				</div>
			{/if}
		{/if}
	</div>
</fieldset>
