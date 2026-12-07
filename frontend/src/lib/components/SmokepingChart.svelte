<script lang="ts">
	import { untrack } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import {
		buildSmokepingChart,
		formatMs,
		formatPercent,
		sourceBadgeStyle,
		type BuiltSmokepingChart,
		type HoverState
	} from '#lib/components/chart-engine.js';
	import {
		formatHktDateTime,
		getProbeTerms,
		i18n,
		preferences,
		siteConfig,
		t,
		theme,
		uiThemeLoader,
		type SmokepingHistory,
		type SmokepingHistorySeries,
		type SmokepingSource
	} from '#lib';

	interface Props {
		history: SmokepingHistory;
		sources: SmokepingSource[];
		height?: number;
		yScale?: 'zero' | 'auto';
		probe?: string | null;
	}

	let { history, sources, height = 340, yScale = 'zero', probe = null }: Props = $props();

	const probeTerms = $derived(getProbeTerms(probe));
	const themeBundle = $derived(uiThemeLoader.bundle);
	const chartTheme = $derived(themeBundle?.chartTheme ?? null);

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
		`${themeBundle?.id ?? ''}|${theme.isDark}|${preferences.font}|${yScale}|${height}|${i18n.locale}|${history.target}|${history.end - history.start}|${history.cf}|${activeSeries.map((s) => `${s.source}:${sourceMap.get(s.source)?.color ?? ''}`).join(',')}`
	);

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

		if (!el || seriesList.length === 0 || !chartTheme) {
			destroyChart();
			isZoomed = false;
			return;
		}

		// Reuse existing uPlot instance when structure/theme is unchanged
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

		const palette = chartTheme.resolve({
			isDark: theme.isDark,
			fontStack: preferences.font
		});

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

<div class="relative w-full select-none">
	{#if activeSeries.length === 0}
		<div
			class="flex w-full items-center justify-center text-xs text-ink-muted"
			style="height: {height}px;"
		>
			{t('chart.noData')}
		</div>
	{:else}
		{#if isZoomed}
			<button
				type="button"
				onclick={resetZoom}
				class="absolute top-2 right-3 z-20 rounded border border-accent/30 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent transition-opacity hover:opacity-90"
			>
				{t('chart.resetZoom')}
			</button>
		{/if}

		<div bind:this={containerEl} class="smokeping-uplot w-full"></div>
		<span
			aria-hidden="true"
			class="pointer-events-none absolute right-1 bottom-2 text-[10px] leading-none text-ink-muted/80"
		>
			{siteConfig.timezoneLabel}
		</span>
	{/if}

	{#if hover}
		{@const flipLeft = hover.x > hover.width * 0.62}
		<div
			class="pointer-events-none absolute top-3 z-30 min-w-44 rounded border border-line bg-surface-elevated/95 px-2.5 py-2 text-[11px] backdrop-blur-xs"
			style="left: {flipLeft ? 'auto' : `${Math.max(64, hover.x + 68)}px`}; right: {flipLeft
				? `${Math.max(16, hover.width - hover.x + 16)}px`
				: 'auto'}; box-shadow: var(--shadow-popover);"
		>
			<div class="mb-1.5 border-b border-line-subtle pb-1 text-ink-muted tabular-nums">
				{formatHktDateTime(hover.timestamp)}
			</div>

			{#if isSingleSmokeMode && hover.rows[0]}
				{@const r = hover.rows[0]}
				<div class="space-y-1 tabular-nums">
					<div class="flex items-center justify-between gap-4">
						<span class="text-ink-secondary">{t('metric.median')}</span>
						<span class="font-medium text-ink">{formatMs(r.medianMs)}</span>
					</div>
					<div class="flex items-center justify-between gap-4">
						<span class="text-ink-secondary">{t('chart.hoverRange')}</span>
						<span class="text-ink">{formatMs(r.minMs)} – {formatMs(r.maxMs)}</span>
					</div>
					<div class="flex items-center justify-between gap-4">
						<span class="text-ink-secondary">{t(probeTerms.shortLossHeaderKey)}</span>
						<span
							class={(r.lossPercent ?? 0) >= 50
								? 'font-medium text-status-error'
								: (r.lossPercent ?? 0) > 0
									? 'text-status-warn'
									: 'text-ink-secondary'}
						>
							{formatPercent(r.lossPercent)}
						</span>
					</div>
				</div>
			{:else}
				<div class="space-y-1 tabular-nums">
					{#each hover.rows as r (r.sourceId)}
						<div class="flex items-center justify-between gap-3">
							<span
								style={sourceBadgeStyle(r.color)}
								class="inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] leading-none"
							>
								{r.name}
							</span>
							<span class="flex items-center gap-1.5">
								<span class="font-medium text-ink">
									{formatMs(r.medianMs)}
								</span>
								{#if (r.lossPercent ?? 0) > 0}
									<span
										class={(r.lossPercent ?? 0) >= 50 ? 'text-status-error' : 'text-status-warn'}
									>
										({formatPercent(r.lossPercent)})
									</span>
								{/if}
							</span>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.smokeping-uplot :global(.u-wrap) {
		font-family: var(--font-app);
	}

	.smokeping-uplot :global(.u-cursor-x) {
		border-right: 1px dashed var(--uplot-cursor, var(--border-strong));
	}

	.smokeping-uplot :global(.u-select) {
		background: var(--accent-soft);
		opacity: 0.45;
	}
</style>
