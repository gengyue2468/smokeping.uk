<script lang="ts">
	import LoadingIndicator from './LoadingIndicator.svelte';
	import SmokepingChart from './SmokepingChart.svelte';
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
	let chartHeight = $state(320);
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
	const sampleCount = $derived(history?.series[0]?.rows.length ?? 0);

	$effect(() => {
		const mq = window.matchMedia('(max-width: 639px)');
		const sync = (matches: boolean) => {
			chartHeight = matches ? 240 : 320;
		};
		sync(mq.matches);
		const onChange = (event: MediaQueryListEvent) => sync(event.matches);
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	});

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

<section
	use:onceVisible={() => (enteredViewport = true)}
	class="system-section dashboard-card system-chart-card"
	aria-label={targetTitle}
>
	<div class="ranking-row">
		<div class="ranking-row__main">
			<span class="ranking-row__value font-num">#{rank}</span>
			<a {href} class="ranking-row__name link-strong" title={targetTitle}>
				<TargetLabel text={targetTitle} truncate={false} />
			</a>
			<SourceBadge
				label={resolveSourceLabel(source ?? entry.source, i18n.locale)}
				color={source?.color ?? null}
			/>
		</div>

		<span class="ranking-row__value font-num">
			{#if chartDef?.unit === 'percent'}
				{formatPercent(entry.value)}
			{:else}
				{formatMsNum(entry.value)}<span class="metric-cell__unit">ms</span>
			{/if}
		</span>
	</div>

	<div class="chart-panel">
		{#if error}
			<div class="chart-error">
				<p>{error}</p>
				<button type="button" class="p-button is-small" onclick={() => loader.reload()}>
					{t('common.retry')}
				</button>
			</div>
		{:else}
			<div class="chart-body {loading ? 'is-loading' : ''}" style="height: {chartHeight}px;">
				{#if history}
					<SmokepingChart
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
								style="background-color: {source?.color ?? 'var(--vf-color-text-muted)'};"
							></span>
							{t('metric.median')}
						</span>
					</div>
					<div class="chart-legend__controls">
						{#if loading}
							<LoadingIndicator label={t('chart.loading')} />
						{:else}
							<span class="chart-meta">{t('common.samples', { count: sampleCount })}</span>
						{/if}
						<YScaleToggle value={yScale} onChange={onYScaleChange} />
					</div>
				</div>
			{/if}
		{/if}
	</div>
</section>
