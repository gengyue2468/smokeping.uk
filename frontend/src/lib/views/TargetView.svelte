<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import DataTable from '#lib/components/DataTable.svelte';
	import LoadingIndicator from '#lib/components/LoadingIndicator.svelte';
	import LazySmokepingChart from '#lib/components/LazySmokepingChart.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import UpdatedAt from '#lib/components/UpdatedAt.svelte';
	import YScaleToggle from '#lib/components/YScaleToggle.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import type { TabItem } from '#lib/components/tabs.js';
	import { HistoryLoader } from '#lib/utils/history-loader.svelte.js';
	import {
		appState,
		appStore,
		formatHktDateTime,
		getProbeTerms,
		i18n,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingStore,
		t,
		targetHref,
		type SmokepingRange,
		type SmokepingSource
	} from '#lib';
	import {
		SMOKEPING_RANGES as RANGES,
		formatMsNum,
		formatPercent,
		formatStep,
		sourceBadgeStyle,
		type YScale
	} from '#lib/utils/ui.js';
	import {
		computeP95,
		formatResolutionLabel,
		formatSamplesLabel,
		resolveActiveSource,
		resolveLastSampleUpdatedAt,
		resolveSelectedRange
	} from '#lib/utils/target-helpers.js';
	import { lossTone } from '#lib/utils/home-data.js';

	interface Props {
		targetId: string;
	}

	let { targetId }: Props = $props();

	const loader = new HistoryLoader();
	const history = $derived(loader.history);
	const loading = $derived(loader.loading);
	const error = $derived(loader.error);
	const chartHeight = 240;
	const yScale = $derived<YScale>(appState.state.preferredYScale);

	function setYScale(next: YScale) {
		appStore.getState().setPreferredYScale(next);
	}

	const target = $derived(smokepingStore.targetById.get(targetId) ?? null);
	const probeTerms = $derived(getProbeTerms(target?.probe));

	const targetSources = $derived.by<SmokepingSource[]>(() => {
		if (!target) return [];
		return target.sources
			.map((id) => smokepingStore.sourceById.get(id))
			.filter((s): s is SmokepingSource => s !== undefined);
	});

	const selectedRange = $derived<SmokepingRange>(
		resolveSelectedRange(page.url.searchParams.get('range'), appState.state.preferredRange)
	);

	const activeSource = $derived<string>(
		resolveActiveSource(
			page.url.searchParams.get('source'),
			appState.state.preferredSource,
			targetSources
		)
	);

	const requestedSourceIds = $derived<string[]>(
		activeSource === 'all' ? targetSources.map((s) => s.id) : [activeSource]
	);

	function updateQuery(next: { source?: string; range?: SmokepingRange }) {
		if (next.source !== undefined) {
			appStore.getState().setPreferredSource(next.source);
		}
		if (next.range !== undefined) {
			appStore.getState().setPreferredRange(next.range);
		}
		const source = next.source ?? activeSource;
		const range = next.range ?? selectedRange;
		void goto(targetHref(targetId, { source, range }), { replace: true, reset: false });
	}

	loader.watch(() => ({
		target: targetId,
		sources: requestedSourceIds,
		range: selectedRange
	}));

	const sourceTabItems = $derived<TabItem[]>([
		...(targetSources.length > 1 ? [{ id: 'all', label: t('common.compareAll') }] : []),
		...targetSources.map((s) => ({ id: s.id, label: resolveSourceLabel(s, i18n.locale) }))
	]);

	const primarySeries = $derived(
		activeSource !== 'all' && history
			? (history.series.find((s) => s.source === activeSource) ?? null)
			: null
	);

	const primaryP95 = $derived(computeP95(primarySeries));
	const formatTimestamp = formatHktDateTime;

	const activeSeriesForMeta = $derived(
		primarySeries ?? history?.series.find((s) => s.available) ?? null
	);

	const lastSampleUpdatedAt = $derived<number | null>(
		resolveLastSampleUpdatedAt(targetId, activeSource, targetSources, smokepingStore.sampleMap)
	);

	const resolutionLabel = $derived<string>(formatResolutionLabel(activeSeriesForMeta));
	const samplesLabel = $derived<string>(formatSamplesLabel(primarySeries, history, selectedRange));
	const initialLoading = $derived(loading && !history);

	const metricCells = $derived.by(() => {
		const med = primarySeries?.statistics.medianMs;
		const loss = primarySeries?.statistics.lossPercent;
		return [
			{ label: t('metric.last'), val: med?.last ?? null, loss: false },
			{ label: t('metric.average'), val: med?.average ?? null, loss: false },
			{ label: t('metric.p95'), val: primaryP95, loss: false },
			{ label: t('metric.min'), val: med?.min ?? null, loss: false },
			{ label: t('metric.max'), val: med?.max ?? null, loss: false },
			{ label: t('metric.stddev'), val: med?.stddev ?? null, loss: false },
			{ label: t(probeTerms.avgLossHeaderKey), val: loss?.average ?? null, loss: true }
		];
	});

	const compareColumns = $derived.by(() => [
		{ label: t('common.probe') },
		{ label: t('metric.last'), align: 'right' as const },
		{ label: t('metric.average'), align: 'right' as const },
		{ label: t('metric.p95'), align: 'right' as const },
		{ label: t('metric.min'), align: 'right' as const },
		{ label: t('metric.max'), align: 'right' as const },
		{ label: t('metric.stddev'), align: 'right' as const },
		{ label: t(probeTerms.avgLossHeaderKey), align: 'right' as const }
	]);

	function metricTone(stat: { val: number | null; loss: boolean }): string {
		if (!stat.loss || stat.val === null || stat.val <= 0) return '';
		return `tone-${lossTone(stat.val)}`;
	}
</script>

<div class="center">
	<div class="breadcrumb">
		<a href="/">{t('sidebar.navHome')}</a>
	</div>
	<div class="pagehead">
		<div class="pagehead-title">
			<h1>
				<TargetLabel
					text={resolveTargetLabel(targetId, target?.title ?? targetId, i18n.locale)}
					truncate={false}
				/>
			</h1>
			{#if target?.probe}
				<span class="meta">
					{target.lookup ? `${target.probe} / ${target.lookup}` : target.probe}
				</span>
			{/if}
		</div>
		<UpdatedAt timestamp={lastSampleUpdatedAt} />
	</div>

	<fieldset class="box">
		<legend>{t('target.liveMetrics')}</legend>
		<div class="table-scroll">
			<table class="data-table">
				<thead>
					<tr>
						{#each metricCells as stat (stat.label)}
							<th scope="col">{stat.label}</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					<tr>
						{#each metricCells as stat (stat.label)}
							<td class={metricTone(stat)}>
								{#if stat.val !== null}
									{#if stat.loss}
										{formatPercent(stat.val)}
									{:else}
										{formatMsNum(stat.val)} ms
									{/if}
								{:else}
									-
								{/if}
							</td>
						{/each}
					</tr>
				</tbody>
			</table>
		</div>
	</fieldset>

	<fieldset class="box">
		<legend>{t('target.history')}</legend>
		<div class="chart-tabs">
			{#if sourceTabItems.length > 0}
				<Tabs
					items={sourceTabItems}
					value={activeSource}
					onChange={(id: string) => updateQuery({ source: id })}
					ariaLabel={t('chart.probeSource')}
				/>
			{/if}
			<Tabs
				items={RANGES}
				value={selectedRange}
				onChange={(id: string) => updateQuery({ range: id as SmokepingRange })}
				ariaLabel={t('chart.timeRange')}
			/>
		</div>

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
							sources={targetSources}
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
						{#if activeSource !== 'all'}
							<div class="chart-legend__series">
								<span class="chart-legend__item">
									<span
										class="chart-legend__swatch"
										style="background-color: {smokepingStore.sourceById.get(activeSource)?.color ??
											'var(--muted)'};"
									></span>
									{t(probeTerms.medianLegendKey)}
								</span>
								<span class="chart-legend__item">
									<span class="chart-legend__swatch chart-legend__swatch--spread"></span>
									{t(probeTerms.spreadLegendKey, {
										count: history?.pings ?? target?.pings ?? 20
									})}
								</span>
								<span class="chart-legend__item">
									<span class="chart-legend__swatch chart-legend__swatch--loss"></span>
									{t(probeTerms.lossLegendKey)}
								</span>
							</div>
						{:else}
							<div class="chart-legend__series">
								{#each targetSources as src (src.id)}
									<span class="chart-legend__item">
										<span
											class="chart-legend__swatch"
											style="background-color: {src.color ?? 'var(--muted)'};"
										></span>
										{resolveSourceLabel(src, i18n.locale)}
									</span>
								{/each}
							</div>
						{/if}

						<div class="chart-legend__controls">
							{#if loading}
								<LoadingIndicator label={t('chart.loading')} />
							{/if}
							<YScaleToggle value={yScale} onChange={setYScale} />
						</div>
					</div>
				{/if}
			{/if}
		</div>
	</fieldset>

	{#if activeSource === 'all' && history && history.series.length > 1}
		<fieldset class="box" aria-label={t('common.compareAll')}>
			<legend>{t('common.compareAll')}</legend>
			<DataTable columns={compareColumns} label={t('common.compareAll')}>
				{#each history.series as s (s.source)}
					{@const med = s.statistics.medianMs}
					{@const loss = s.statistics.lossPercent}
					{@const p95 = computeP95(s)}
					<tr>
						<td>
							<button
								type="button"
								class="source-badge source-badge--button"
								style={sourceBadgeStyle(smokepingStore.sourceById.get(s.source)?.color ?? null)}
								onclick={() => updateQuery({ source: s.source })}
							>
								{resolveSourceLabel(
									smokepingStore.sourceById.get(s.source) ?? s.source,
									i18n.locale
								)}
							</button>
						</td>
						<td class="num font-num">
							{med?.last !== null && med?.last !== undefined ? `${formatMsNum(med.last)} ms` : '—'}
						</td>
						<td class="num font-num">
							{med?.average !== null && med?.average !== undefined
								? `${formatMsNum(med.average)} ms`
								: '—'}
						</td>
						{#each [p95, med?.min ?? null, med?.max ?? null, med?.stddev ?? null] as val, vIdx (vIdx)}
							<td class="num font-num">
								{val !== null ? `${formatMsNum(val)} ms` : '—'}
							</td>
						{/each}
						<td class="num">
							<span class="font-num tone-{lossTone(loss?.average)}">
								{formatPercent(loss?.average)}
							</span>
						</td>
					</tr>
				{/each}
			</DataTable>
		</fieldset>
	{/if}
</div>

{#if target}
	<aside class="rightinfo" aria-label={t('common.target')}>
		<fieldset class="box">
			<legend>{t('common.target')}</legend>
			<dl class="kv">
				<dt>{t('target.propProbe')}</dt>
				<dd>
					{target.probe ?? '—'}{#if target.lookup}<span class="muted">
							/ {target.lookup}
						</span>{/if}
				</dd>
				<dt>{t('target.propInterval')}</dt>
				<dd>
					{formatStep(target.step)}
					<span class="muted">/</span>
					{t(probeTerms.countKey, { count: target.pings })}
				</dd>
				<dt>{t('target.propResolution')}</dt>
				<dd>{resolutionLabel}</dd>
				<dt>{t('target.propSamples')}</dt>
				<dd>{samplesLabel}</dd>
				<dt>{t('target.propSources')}</dt>
				<dd>{t('common.probesCount', { count: targetSources.length })}</dd>
				<dt>{t('target.propLastSample')}</dt>
				<dd>{formatTimestamp(lastSampleUpdatedAt)}</dd>
				{#if target.remark}
					<dt>{t('target.propRemark')}</dt>
					<dd>{target.remark}</dd>
				{/if}
			</dl>
		</fieldset>
	</aside>
{/if}
