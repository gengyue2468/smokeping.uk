<script lang="ts">
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import {
		HKT_TIMEZONE,
		formatHktAxisTicks,
		formatHktDateTime,
		getProbeTerms,
		i18n,
		preferences,
		resolveSourceLabel,
		siteConfig,
		t,
		theme,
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

	let containerEl = $state<HTMLDivElement | null>(null);
	let uplotInstance: uPlot | null = null;
	let isZoomed = $state(false);

	interface HoverRow {
		sourceId: string;
		name: string;
		color: string;
		medianMs: number | null;
		minMs: number | null;
		maxMs: number | null;
		lossPercent: number | null;
	}

	interface HoverState {
		x: number;
		y: number;
		width: number;
		timestamp: number;
		rows: HoverRow[];
	}

	let hover = $state<HoverState | null>(null);

	const sourceMap = $derived.by(() => {
		const map = new Map<string, SmokepingSource>();
		for (const s of sources) map.set(s.id, s);
		return map;
	});

	const activeSeries = $derived<SmokepingHistorySeries[]>(
		history.series.filter((s) => s.available && s.rows.length > 0)
	);

	const isSingleSmokeMode = $derived(activeSeries.length === 1);

	function formatMs(value: number | null): string {
		if (value === null || Number.isNaN(value)) return '—';
		if (value < 10) return `${value.toFixed(2)} ms`;
		if (value < 100) return `${value.toFixed(1)} ms`;
		return `${Math.round(value)} ms`;
	}

	function formatAxisMs(value: number, step?: number): string {
		if (value === 0) return '0 ms';
		if (step !== undefined && step > 0) {
			if (step < 0.1) return `${value.toFixed(2)} ms`;
			if (step < 1) return `${value.toFixed(1)} ms`;
		}
		if (value < 1) return `${value.toFixed(2)} ms`;
		if (value < 10) return `${value.toFixed(1)} ms`;
		return `${Math.round(value)} ms`;
	}

	function formatPercent(value: number | null): string {
		if (value === null || Number.isNaN(value)) return '—';
		if (value === 0) return '0%';
		if (value >= 10) return `${Math.round(value)}%`;
		return `${value.toFixed(1)}%`;
	}

	function formatHoverTime(unixSeconds: number): string {
		return formatHktDateTime(unixSeconds);
	}

	function hexToRgb(hex: string): [number, number, number] | null {
		const clean = hex.replace('#', '').trim();
		if (clean.length !== 6) return null;
		const num = Number.parseInt(clean, 16);
		if (Number.isNaN(num)) return null;
		return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
	}

	function sourceBadgeStyle(color: string | null | undefined): string {
		if (!color) {
			return 'color: var(--text-secondary); background-color: var(--bg-tertiary);';
		}
		return `color: color-mix(in srgb, ${color} 38%, var(--text-primary)); background-color: color-mix(in srgb, ${color} 12%, var(--bg-tertiary));`;
	}

	function rgbaFromColor(hex: string | null | undefined, alpha: number, isDark: boolean): string {
		const rgb = hex ? hexToRgb(hex) : null;
		if (rgb) return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
		return isDark ? `rgba(220, 220, 220, ${alpha})` : `rgba(55, 53, 47, ${alpha})`;
	}

	function buildAlignedDataset(seriesList: SmokepingHistorySeries[]) {
		const timestampSet = new Set<number>();
		const rowMaps = seriesList.map((s) => {
			const m = new Map<number, Array<number | null>>();
			for (let i = 0; i < s.rows.length; i++) {
				const ts = s.start + (i + 1) * s.step;
				timestampSet.add(ts);
				m.set(ts, s.rows[i]);
			}
			return m;
		});

		const timestamps = Array.from(timestampSet).sort((a, b) => a - b);
		const alignedRows = rowMaps.map((m) => timestamps.map((ts) => m.get(ts) ?? null));
		const medianSeries = alignedRows.map((rows) => rows.map((row) => (row ? row[0] : null)));

		let yMax = 0;
		for (let sIdx = 0; sIdx < alignedRows.length; sIdx++) {
			const rows = alignedRows[sIdx];
			for (const row of rows) {
				if (!row) continue;
				if (seriesList.length === 1) {
					// Include outer ping spread for single-source smoke mode
					for (let k = 3; k < row.length; k++) {
						const v = row[k];
						if (v !== null && v > yMax) yMax = v;
					}
				}
				const med = row[0];
				if (med !== null && med > yMax) yMax = med;
			}
		}

		return {
			timestamps,
			alignedRows,
			data: [timestamps, ...medianSeries] as uPlot.AlignedData,
			yMax
		};
	}

	function resetZoom() {
		if (!uplotInstance) return;
		const xData = uplotInstance.data[0];
		if (xData.length >= 2) {
			uplotInstance.setScale('x', { min: xData[0], max: xData[xData.length - 1] });
		}
		isZoomed = false;
	}

	$effect(() => {
		const el = containerEl;
		const seriesList = activeSeries;
		const isLegacy = preferences.isLegacy;
		const isDark = !isLegacy && theme.isDark;
		const fontStack = preferences.font;
		const chartHeight = height;
		const scaleMode = yScale;

		const axisFont = isLegacy
			? "10px 'Courier New', Courier, monospace"
			: fontStack === 'sans'
				? "11px 'IBM Plex Sans', sans-serif"
				: fontStack === 'serif'
					? "11px 'IBM Plex Serif', serif"
					: "11px 'IBM Plex Mono', monospace";

		if (!el || seriesList.length === 0) {
			uplotInstance?.destroy();
			uplotInstance = null;
			hover = null;
			isZoomed = false;
			return;
		}

		const { timestamps, alignedRows, data, yMax } = buildAlignedDataset(seriesList);
		if (timestamps.length === 0) return;

		const textColor = isLegacy
			? '#222222'
			: isDark
				? 'rgba(255, 255, 255, 0.54)'
				: 'rgba(55, 53, 47, 0.58)';
		const gridColor = isLegacy
			? 'rgba(195, 45, 45, 0.34)'
			: isDark
				? 'rgba(255, 255, 255, 0.06)'
				: 'rgba(55, 53, 47, 0.07)';
		const tickColor = isLegacy ? '#555555' : gridColor;
		const cursorColor = isLegacy
			? 'rgba(136, 24, 24, 0.45)'
			: isDark
				? 'rgba(255, 255, 255, 0.22)'
				: 'rgba(55, 53, 47, 0.22)';
		const smokeRgb = isLegacy ? '80, 80, 80' : isDark ? '210, 214, 224' : '55, 53, 47';

		const singleMode = seriesList.length === 1;
		const fullMinX = timestamps[0];
		const fullMaxX = timestamps[timestamps.length - 1];
		const steppedPaths =
			isLegacy && uPlot.paths.stepped ? uPlot.paths.stepped({ align: 1 }) : undefined;

		const uSeries: uPlot.Series[] = [
			{},
			...seriesList.map((s) => {
				const meta = sourceMap.get(s.source);
				const stroke = meta?.color ?? (isDark ? '#d4d4d4' : '#008800');
				return {
					label: resolveSourceLabel(meta ?? s.source, i18n.locale),
					stroke,
					width: isLegacy ? 1.4 : singleMode ? 1.75 : 1.5,
					paths: steppedPaths,
					spanGaps: false,
					points: {
						show: false
					}
				} satisfies uPlot.Series;
			})
		];

		const opts: uPlot.Options = {
			width: Math.max(el.clientWidth, 300),
			height: chartHeight,
			padding: [12, 22, 0, 0],
			tzDate: (ts) => uPlot.tzDate(new Date(ts * 1e3), HKT_TIMEZONE),
			legend: { show: false },
			cursor: {
				drag: { x: true, y: false, uni: 50 },
				points: {
					size: 6,
					width: 1.5,
					fill: isDark ? '#191919' : '#ffffff'
				},
				y: false
			},
			scales: {
				x: { time: true },
				y: {
					auto: true,
					range: (u, dataMin, dataMax) => {
						const minX = u.scales.x.min ?? fullMinX;
						const maxX = u.scales.x.max ?? fullMaxX;
						let visMin = Number.POSITIVE_INFINITY;
						let visMax = Number.NEGATIVE_INFINITY;

						for (let sIdx = 0; sIdx < alignedRows.length; sIdx++) {
							const rows = alignedRows[sIdx];
							for (let i = 0; i < timestamps.length; i++) {
								const ts = timestamps[i];
								if (ts < minX || ts > maxX) continue;
								const row = rows[i];
								if (!row) continue;
								if (singleMode) {
									for (let k = 3; k < row.length; k++) {
										const v = row[k];
										if (v !== null) {
											if (v < visMin) visMin = v;
											if (v > visMax) visMax = v;
										}
									}
								}
								const med = row[0];
								if (med !== null) {
									if (med < visMin) visMin = med;
									if (med > visMax) visMax = med;
								}
							}
						}

						const hasVis = Number.isFinite(visMin) && Number.isFinite(visMax);

						if (scaleMode === 'auto') {
							const lo = hasVis ? visMin : dataMin;
							const hi = hasVis ? visMax : dataMax;
							if (lo == null || hi == null || !Number.isFinite(lo) || !Number.isFinite(hi)) {
								return [0, 10];
							}
							const rawSpan = hi - lo;
							const pad = rawSpan > 0 ? rawSpan * 0.14 : Math.max(hi * 0.05, 0.2);
							const min = Math.max(0, lo - pad);
							const max = hi + pad;
							return [min, max > min ? max : min + 1];
						}

						const top = Math.max(dataMax || 0, hasVis ? visMax : singleMode ? yMax : 0);
						return [0, top > 0 ? top * 1.1 : 10];
					}
				}
			},
			axes: [
				{
					stroke: textColor,
					font: axisFont,
					ticks: { stroke: tickColor, width: 1, size: 4 },
					grid: { stroke: gridColor, width: 1, dash: isLegacy ? [1, 2] : undefined },
					values: (u, vals) => {
						const span = (u.scales.x.max ?? 0) - (u.scales.x.min ?? 0);
						return formatHktAxisTicks(vals, span);
					}
				},
				{
					stroke: textColor,
					font: axisFont,
					size: 58,
					ticks: { stroke: tickColor, width: 1, size: 4 },
					grid: { stroke: gridColor, width: 1, dash: isLegacy ? [1, 2] : undefined },
					values: (_u, vals) => {
						const step = vals.length >= 2 ? Math.abs(vals[1] - vals[0]) : undefined;
						return vals.map((v) => formatAxisMs(v, step));
					}
				}
			],
			series: uSeries,
			hooks: {
				setScale: [
					(u, key) => {
						if (key !== 'x') return;
						const min = u.scales.x.min ?? fullMinX;
						const max = u.scales.x.max ?? fullMaxX;
						isZoomed = min > fullMinX + 1 || max < fullMaxX - 1;
					}
				],
				drawAxes: [
					(u) => {
						const ctx = u.ctx;
						const { left, top, width, height: plotH } = u.bbox;
						const minIdx = u.scales.x.min ?? fullMinX;
						const maxIdx = u.scales.x.max ?? fullMaxX;

						ctx.save();
						ctx.beginPath();
						ctx.rect(left, top, width, plotH);
						ctx.clip();

						if (singleMode) {
							const rows = alignedRows[0];
							const stepPx =
								timestamps.length > 1
									? Math.max(
											2,
											Math.abs(
												u.valToPos(timestamps[1], 'x', true) - u.valToPos(timestamps[0], 'x', true)
											)
										)
									: 6;
							const barW = Math.min(stepPx * 0.92, 18);

							// 1. Loss background tint & bottom strip
							for (let i = 0; i < timestamps.length; i++) {
								const ts = timestamps[i];
								if (ts < minIdx - 600 || ts > maxIdx + 600) continue;
								const row = rows[i];
								if (!row) continue;
								const loss = row[1];
								if (loss === null || loss <= 0) continue;

								const x = u.valToPos(ts, 'x', true);
								const isHigh = loss >= 50;
								ctx.fillStyle = isHigh
									? isDark
										? 'rgba(255, 115, 105, 0.14)'
										: 'rgba(212, 76, 71, 0.12)'
									: isDark
										? 'rgba(255, 163, 68, 0.10)'
										: 'rgba(217, 115, 13, 0.09)';
								ctx.fillRect(x - barW / 2, top, barW, plotH);

								ctx.fillStyle = isHigh
									? isDark
										? 'rgba(255, 115, 105, 0.72)'
										: 'rgba(212, 76, 71, 0.72)'
									: isDark
										? 'rgba(255, 163, 68, 0.65)'
										: 'rgba(217, 115, 13, 0.65)';
								ctx.fillRect(
									x - barW / 2,
									top + plotH - 3 * devicePixelRatio,
									barW,
									3 * devicePixelRatio
								);
							}

							// 2. Classic SmokePing layered ping spread ("smoke")
							const numPings = Math.max(0, history.pings || 20);
							const half = Math.floor(numPings / 2);

							for (let i = 0; i < timestamps.length; i++) {
								const ts = timestamps[i];
								if (ts < minIdx - 600 || ts > maxIdx + 600) continue;
								const row = rows[i];
								if (!row) continue;

								const pings: number[] = [];
								for (let k = 3; k < row.length; k++) {
									const v = row[k];
									if (v !== null) pings.push(v);
								}
								if (pings.length < 2) continue;

								const x = u.valToPos(ts, 'x', true);
								const layers = Math.min(half, Math.floor(pings.length / 2));

								for (let layer = 0; layer < layers; layer++) {
									const lo = pings[layer];
									const hi = pings[pings.length - 1 - layer];
									if (hi <= lo) continue;

									const yTop = u.valToPos(hi, 'y', true);
									const yBot = u.valToPos(lo, 'y', true);
									const rectH = Math.max(1, yBot - yTop);
									const alpha =
										(isDark ? 0.048 : 0.055) * (0.65 + (layer / Math.max(1, layers)) * 0.75);

									ctx.fillStyle = `rgba(${smokeRgb}, ${alpha.toFixed(3)})`;
									ctx.fillRect(x - barW / 2, yTop, barW, rectH);
								}
							}
						} else {
							// Subtle loss tick markers at bottom in multi-source overlay mode
							for (let sIdx = 0; sIdx < seriesList.length; sIdx++) {
								const rows = alignedRows[sIdx];
								const meta = sourceMap.get(seriesList[sIdx].source);
								for (let i = 0; i < timestamps.length; i++) {
									const ts = timestamps[i];
									if (ts < minIdx || ts > maxIdx) continue;
									const row = rows[i];
									if (!row || row[1] === null || row[1] <= 0) continue;
									const x = u.valToPos(ts, 'x', true);
									ctx.fillStyle = rgbaFromColor(meta?.color, 0.55, isDark);
									ctx.fillRect(
										x - 1.5,
										top + plotH - 3 * devicePixelRatio,
										3,
										3 * devicePixelRatio
									);
								}
							}
						}

						ctx.restore();
					},
					(u) => {
						if (!isLegacy) return;
						const ctx = u.ctx;
						const dpr = devicePixelRatio || 1;
						const { left, top, width, height: plotH } = u.bbox;
						const right = left + width;
						const bottom = top + plotH;

						ctx.save();
						// Crisp RRDtool inner plot border (axes)
						ctx.strokeStyle = '#666666';
						ctx.lineWidth = 1 * dpr;
						ctx.beginPath();
						ctx.moveTo(left, top - 4 * dpr);
						ctx.lineTo(left, bottom);
						ctx.lineTo(right + 4 * dpr, bottom);
						ctx.stroke();

						// Classic RRDtool dark-red arrowheads on Y-top and X-right
						ctx.fillStyle = '#8b1e1e';
						const a = 3.5 * dpr;
						// Y-axis top arrow
						ctx.beginPath();
						ctx.moveTo(left, top - 8 * dpr);
						ctx.lineTo(left - a, top - 2 * dpr);
						ctx.lineTo(left + a, top - 2 * dpr);
						ctx.closePath();
						ctx.fill();
						// X-axis right arrow
						ctx.beginPath();
						ctx.moveTo(right + 8 * dpr, bottom);
						ctx.lineTo(right + 2 * dpr, bottom - a);
						ctx.lineTo(right + 2 * dpr, bottom + a);
						ctx.closePath();
						ctx.fill();
						ctx.restore();
					}
				],
				setCursor: [
					(u) => {
						const idx = u.cursor.idx;
						const left = u.cursor.left;
						const top = u.cursor.top;

						if (
							idx == null ||
							left == null ||
							top == null ||
							left < 0 ||
							idx >= timestamps.length
						) {
							hover = null;
							return;
						}

						const rows: HoverRow[] = seriesList.map((s, sIdx) => {
							const meta = sourceMap.get(s.source);
							const row = alignedRows[sIdx][idx];
							let minMs: number | null = null;
							let maxMs: number | null = null;
							if (row) {
								for (let k = 3; k < row.length; k++) {
									const v = row[k];
									if (v === null) continue;
									if (minMs === null || v < minMs) minMs = v;
									if (maxMs === null || v > maxMs) maxMs = v;
								}
							}
							return {
								sourceId: s.source,
								name: resolveSourceLabel(meta ?? s.source, i18n.locale),
								color: meta?.color ?? (isDark ? '#d4d4d4' : '#37352f'),
								medianMs: row ? row[0] : null,
								minMs,
								maxMs,
								lossPercent: row ? row[1] : null
							};
						});

						if (!singleMode) {
							rows.sort((a, b) => {
								if (a.medianMs === null && b.medianMs === null) return 0;
								if (a.medianMs === null) return 1;
								if (b.medianMs === null) return -1;
								return b.medianMs - a.medianMs;
							});
						}

						hover = {
							x: left,
							y: top,
							width: u.bbox.width / devicePixelRatio,
							timestamp: timestamps[idx],
							rows
						};
					}
				]
			}
		};

		// Style cursor hairline
		el.style.setProperty('--uplot-cursor', cursorColor);

		uplotInstance?.destroy();
		el.innerHTML = '';
		const instance = new uPlot(opts, data, el);
		uplotInstance = instance;

		const resizeObserver = new ResizeObserver((entries) => {
			for (const entry of entries) {
				const nextWidth = Math.floor(entry.contentRect.width);
				if (nextWidth > 0 && uplotInstance) {
					uplotInstance.setSize({ width: nextWidth, height: chartHeight });
				}
			}
		});
		resizeObserver.observe(el);

		return () => {
			resizeObserver.disconnect();
			instance.destroy();
			if (uplotInstance === instance) {
				uplotInstance = null;
			}
			hover = null;
		};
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

	{#if hover && !preferences.isLegacy}
		{@const flipLeft = hover.x > hover.width * 0.62}
		<div
			class="pointer-events-none absolute top-3 z-30 min-w-44 px-2.5 py-2 text-[11px] {preferences.isLegacy
				? 'legacy-rrd-mono border border-[#888888] bg-[#f3f3f3] text-[#111111]'
				: 'rounded border border-line bg-surface-elevated/95 backdrop-blur-xs'}"
			style="left: {flipLeft ? 'auto' : `${Math.max(64, hover.x + 68)}px`}; right: {flipLeft
				? `${Math.max(16, hover.width - hover.x + 16)}px`
				: 'auto'}; box-shadow: {preferences.isLegacy
				? '2px 2px 0 rgba(0,0,0,0.18)'
				: 'var(--shadow-popover)'};"
		>
			<div
				class="mb-1.5 border-b pb-1 tabular-nums {preferences.isLegacy
					? 'border-[#cccccc] text-[#444444]'
					: 'border-line-subtle text-ink-muted'}"
			>
				{formatHoverTime(hover.timestamp)}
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
							{#if preferences.isLegacy}
								<span class="inline-flex items-center gap-1.5 text-[11px] text-[#111111]">
									<span
										class="inline-block size-2.5 shrink-0 border border-[#111111]"
										style="background-color: {r.color};"
									></span>
									<span>{r.name}</span>
								</span>
							{:else}
								<span
									style={sourceBadgeStyle(r.color)}
									class="inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] leading-none"
								>
									{r.name}
								</span>
							{/if}
							<span class="flex items-center gap-1.5">
								<span class="font-medium {preferences.isLegacy ? 'text-[#111111]' : 'text-ink'}">
									{formatMs(r.medianMs)}
								</span>
								{#if (r.lossPercent ?? 0) > 0}
									<span
										class={preferences.isLegacy
											? (r.lossPercent ?? 0) >= 50
												? 'font-bold text-[#991b1b]'
												: 'text-[#8a6d3b]'
											: (r.lossPercent ?? 0) >= 50
												? 'text-status-error'
												: 'text-status-warn'}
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
