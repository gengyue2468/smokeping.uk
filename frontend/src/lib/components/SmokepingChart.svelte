<script lang="ts">
	import { untrack } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import SourceBadge from './SourceBadge.svelte';
	import {
		buildSmokepingChart,
		resolveChartPalette,
		type BuiltSmokepingChart,
		type HoverState
	} from './chart-engine.js';
	import { formatHktDateTime } from '#lib/utils/time.js';
	import { formatMs, formatPercent } from '#lib/utils/ui.js';
	import { getProbeTerms, siteConfig } from '#lib/config/index.js';
	import { i18n, t } from '#lib/stores/i18n.svelte.js';
	import { theme } from '#lib/stores/theme.svelte.js';
	import { lossTone as lossStatus } from '#lib/utils/home-data.js';
	import type {
		SmokepingHistory,
		SmokepingHistorySeries,
		SmokepingSource
	} from '#lib/api/smokeping.js';

	interface Props {
		history: SmokepingHistory;
		sources: SmokepingSource[];
		height?: number;
		yScale?: 'zero' | 'auto';
		probe?: string | null;
	}

	let { history, sources, height = 340, yScale = 'zero', probe = null }: Props = $props();

	const probeTerms = $derived(getProbeTerms(probe));

	let containerEl = $state<HTMLDivElement | null>(null);
	let isZoomed = $state(false);
	let hover = $state<HoverState | null>(null);

	let uplotInstance: uPlot | null = null;
	let resizeObserver: ResizeObserver | null = null;
	let chartUpdate: BuiltSmokepingChart['update'] | null = null;
	let activeEl: HTMLDivElement | null = null;
	let activeStructureKey = '';

	const sourceMap = $derived.by(() => {
		const map = new Map<string, SmokepingSource>();
		for (const s of sources) map.set(s.id, s);
		return map;
	});

	const activeSeries = $derived<SmokepingHistorySeries[]>(
		history.series.filter((s) => s.available && s.rows.length > 0)
	);

	const isSingleSmokeMode = $derived(activeSeries.length === 1);

	const structureKey = $derived(
		`${theme.isDark}|${yScale}|${height}|${i18n.locale}|${history.target}|${history.end - history.start}|${history.cf}|${activeSeries.map((s) => `${s.source}:${sourceMap.get(s.source)?.color ?? ''}`).join(',')}`
	);

	function lossTone(value: number | null | undefined): string {
		const tone = lossStatus(value);
		if (tone === 'error') return 'is-error';
		if (tone === 'warn') return 'is-warn';
		return '';
	}

	function destroyChart() {
		resizeObserver?.disconnect();
		resizeObserver = null;
		uplotInstance?.destroy();
		uplotInstance = null;
		chartUpdate = null;
		activeEl = null;
		activeStructureKey = '';
		hover = null;
	}

	function resetZoom() {
		if (!uplotInstance) return;
		const xData = uplotInstance.data[0];
		if (xData.length >= 2) {
			uplotInstance.setScale('x', { min: xData[0], max: xData[xData.length - 1] });
		}
		isZoomed = false;
	}

	$effect(() => () => destroyChart());

	$effect(() => {
		const el = containerEl;
		const seriesList = activeSeries;
		const chartHeight = height;
		const currentKey = structureKey;
		const currentLocale = i18n.locale;
		const isDark = theme.isDark;

		if (!el || seriesList.length === 0) {
			destroyChart();
			isZoomed = false;
			return;
		}

		if (uplotInstance && chartUpdate && activeEl === el && activeStructureKey === currentKey) {
			const nextData = chartUpdate({
				history,
				seriesList,
				sourceMap,
				locale: currentLocale
			});
			if (nextData) {
				uplotInstance.setData(nextData, !untrack(() => isZoomed));
			}
			return;
		}

		const palette = resolveChartPalette(isDark);

		const built = buildSmokepingChart({
			width: el.clientWidth,
			height: chartHeight,
			scaleMode: yScale,
			history,
			seriesList,
			sourceMap,
			locale: currentLocale,
			palette,
			onZoomChange: (zoomed) => (isZoomed = zoomed),
			onHoverChange: (next) => (hover = next)
		});
		if (!built) {
			destroyChart();
			return;
		}

		destroyChart();
		el.style.setProperty('--uplot-cursor', palette.cursorColor);
		el.innerHTML = '';

		const instance = new uPlot(built.opts, built.data, el);
		uplotInstance = instance;
		chartUpdate = built.update;
		activeEl = el;
		activeStructureKey = currentKey;
		isZoomed = false;

		const ro = new ResizeObserver((entries) => {
			for (const entry of entries) {
				const nextWidth = Math.floor(entry.contentRect.width);
				if (nextWidth > 0 && uplotInstance === instance) {
					instance.setSize({ width: nextWidth, height: chartHeight });
				}
			}
		});
		ro.observe(el);
		resizeObserver = ro;
	});
</script>

<div class="chart-canvas">
	{#if activeSeries.length === 0}
		<div class="chart-empty">{t('chart.noData')}</div>
	{:else}
		{#if isZoomed}
			<button type="button" class="chart-reset-button" onclick={resetZoom}>
				{t('chart.resetZoom')}
			</button>
		{/if}
		<div bind:this={containerEl} class="chart-canvas__plot smokeping-uplot"></div>
		<span aria-hidden="true" class="chart-tz">{siteConfig.timezoneLabel}</span>
	{/if}

	{#if hover}
		{@const flipLeft = hover.x > hover.width * 0.62}
		<div
			class="chart-tooltip chart-tooltip--compact"
			style="top: {hover.y}px; left: {flipLeft ? 'auto' : `${hover.x + 12}px`}; right: {flipLeft
				? `${Math.max(8, hover.width - hover.x + 12)}px`
				: 'auto'};"
		>
			<div class="chart-tooltip__time">{formatHktDateTime(hover.timestamp)}</div>

			{#if isSingleSmokeMode && hover.rows[0]}
				{@const r = hover.rows[0]}
				<div class="chart-tooltip__row">
					<span class="chart-tooltip__label">{t('metric.median')}</span>
					<span class="chart-tooltip__value">{formatMs(r.medianMs)}</span>
				</div>
				<div class="chart-tooltip__row">
					<span class="chart-tooltip__label">{t('chart.hoverRange')}</span>
					<span class="chart-tooltip__value">{formatMs(r.minMs)} – {formatMs(r.maxMs)}</span>
				</div>
				<div class="chart-tooltip__row">
					<span class="chart-tooltip__label">{t(probeTerms.shortLossHeaderKey)}</span>
					<span class="chart-tooltip__value {lossTone(r.lossPercent)}">
						{formatPercent(r.lossPercent)}
					</span>
				</div>
			{:else}
				{#each hover.rows as r (r.sourceId)}
					<div class="chart-tooltip__row">
						<SourceBadge label={r.name} color={r.color} />
						<span class="chart-tooltip__value">
							{formatMs(r.medianMs)}
							{#if (r.lossPercent ?? 0) > 0}
								<span class={lossTone(r.lossPercent)}>({formatPercent(r.lossPercent)})</span>
							{/if}
						</span>
					</div>
				{/each}
			{/if}
		</div>
	{/if}
</div>

<style>
	.smokeping-uplot :global(.u-cursor-x) {
		border-right: 1px dashed var(--uplot-cursor, var(--vf-color-border-default));
	}

	.smokeping-uplot :global(.u-select) {
		background: color-mix(in srgb, var(--app-info) 18%, transparent);
		opacity: 0.6;
	}
</style>
