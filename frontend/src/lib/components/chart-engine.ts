import uPlot from 'uplot';
import type { Locale } from '../config/index.js';
import { resolveSourceLabel } from '../config/index.js';
import type {
	SmokepingHistory,
	SmokepingHistorySeries,
	SmokepingSource
} from '../api/smokeping.js';
import type { FontStack } from '../stores/store.svelte.js';
import { HKT_TIMEZONE, formatHktAxisTicks } from '../utils/time.js';

export interface ChartThemeContext {
	isDark: boolean;
	fontStack: FontStack;
}

export interface ResolvedChartPalette {
	isDark: boolean;
	axisFont: string;
	textColor: string;
	gridColor: string;
	tickColor: string;
	cursorColor: string;
	smokeRgb: string;
	gridDash?: number[];
	stepped: boolean;
	strokeWidth: (singleMode: boolean) => number;
	showTooltip: boolean;
	drawAxesOverlay?: (u: uPlot) => void;
}

export interface ChartTheme {
	resolve: (ctx: ChartThemeContext) => ResolvedChartPalette;
}

export interface HoverRow {
	sourceId: string;
	name: string;
	color: string;
	medianMs: number | null;
	minMs: number | null;
	maxMs: number | null;
	lossPercent: number | null;
}

export interface HoverState {
	x: number;
	y: number;
	width: number;
	timestamp: number;
	rows: HoverRow[];
}

export function formatMs(value: number | null): string {
	if (value === null || Number.isNaN(value)) return '—';
	if (value < 10) return `${value.toFixed(2)} ms`;
	if (value < 100) return `${value.toFixed(1)} ms`;
	return `${Math.round(value)} ms`;
}

export function formatAxisMs(value: number, step?: number): string {
	if (value === 0) return '0 ms';
	if (step !== undefined && step > 0) {
		if (step < 0.1) return `${value.toFixed(2)} ms`;
		if (step < 1) return `${value.toFixed(1)} ms`;
	}
	if (value < 1) return `${value.toFixed(2)} ms`;
	if (value < 10) return `${value.toFixed(1)} ms`;
	return `${Math.round(value)} ms`;
}

export function formatPercent(value: number | null): string {
	if (value === null || Number.isNaN(value)) return '—';
	if (value === 0) return '0%';
	if (value >= 10) return `${Math.round(value)}%`;
	return `${value.toFixed(1)}%`;
}

export function sourceBadgeStyle(color: string | null | undefined): string {
	if (!color) {
		return 'color: var(--text-secondary); background-color: var(--bg-tertiary);';
	}
	return `color: color-mix(in srgb, ${color} 38%, var(--text-primary)); background-color: color-mix(in srgb, ${color} 12%, var(--bg-tertiary));`;
}

function hexToRgb(hex: string): [number, number, number] | null {
	const clean = hex.replace('#', '').trim();
	if (clean.length !== 6) return null;
	const num = Number.parseInt(clean, 16);
	if (Number.isNaN(num)) return null;
	return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbaFromColor(hex: string | null | undefined, alpha: number, isDark: boolean): string {
	const rgb = hex ? hexToRgb(hex) : null;
	if (rgb) return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
	return isDark ? `rgba(220, 220, 220, ${alpha})` : `rgba(55, 53, 47, ${alpha})`;
}

export function buildAlignedDataset(seriesList: SmokepingHistorySeries[]) {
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

export interface ChartDataUpdate {
	history: SmokepingHistory;
	seriesList: SmokepingHistorySeries[];
	sourceMap: Map<string, SmokepingSource>;
	locale: Locale;
}

export interface BuildChartParams extends ChartDataUpdate {
	width: number;
	height: number;
	scaleMode: 'zero' | 'auto';
	palette: ResolvedChartPalette;
	onZoomChange: (zoomed: boolean) => void;
	onHoverChange: (hover: HoverState | null) => void;
}

export interface BuiltSmokepingChart {
	opts: uPlot.Options;
	data: uPlot.AlignedData;
	update: (next: ChartDataUpdate) => uPlot.AlignedData | null;
}

export function buildSmokepingChart(params: BuildChartParams): BuiltSmokepingChart | null {
	const { width, height, scaleMode, palette, onZoomChange, onHoverChange } = params;

	const initial = buildAlignedDataset(params.seriesList);
	if (initial.timestamps.length === 0) return null;

	const state = {
		timestamps: initial.timestamps,
		alignedRows: initial.alignedRows,
		yMax: initial.yMax,
		fullMinX: initial.timestamps[0],
		fullMaxX: initial.timestamps[initial.timestamps.length - 1],
		history: params.history,
		seriesList: params.seriesList,
		sourceMap: params.sourceMap,
		locale: params.locale
	};

	const { isDark } = palette;
	const singleMode = state.seriesList.length === 1;
	const steppedPaths =
		palette.stepped && uPlot.paths.stepped ? uPlot.paths.stepped({ align: 1 }) : undefined;

	const uSeries: uPlot.Series[] = [
		{},
		...state.seriesList.map((s) => {
			const meta = state.sourceMap.get(s.source);
			const stroke = meta?.color ?? (isDark ? '#d4d4d4' : '#008800');
			return {
				label: resolveSourceLabel(meta ?? s.source, state.locale),
				stroke,
				width: palette.strokeWidth(singleMode),
				paths: steppedPaths,
				spanGaps: false,
				points: { show: false }
			} satisfies uPlot.Series;
		})
	];

	const drawAxesHooks: Array<(u: uPlot) => void> = [
		(u) => {
			const ctx = u.ctx;
			const { left, top, width: plotW, height: plotH } = u.bbox;
			const { timestamps, alignedRows, fullMinX, fullMaxX, history, seriesList, sourceMap } = state;
			const minIdx = u.scales.x.min ?? fullMinX;
			const maxIdx = u.scales.x.max ?? fullMaxX;

			ctx.save();
			ctx.beginPath();
			ctx.rect(left, top, plotW, plotH);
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
						const alpha = (isDark ? 0.048 : 0.055) * (0.65 + (layer / Math.max(1, layers)) * 0.75);

						ctx.fillStyle = `rgba(${palette.smokeRgb}, ${alpha.toFixed(3)})`;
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
						ctx.fillRect(x - 1.5, top + plotH - 3 * devicePixelRatio, 3, 3 * devicePixelRatio);
					}
				}
			}

			ctx.restore();
		}
	];

	if (palette.drawAxesOverlay) {
		drawAxesHooks.push(palette.drawAxesOverlay);
	}

	const opts: uPlot.Options = {
		width: Math.max(width, 300),
		height,
		padding: [12, 22, 0, 0],
		tzDate: (ts) => uPlot.tzDate(new Date(ts * 1e3), HKT_TIMEZONE),
		legend: { show: false },
		cursor: palette.showTooltip
			? {
					drag: { x: true, y: false, uni: 50 },
					points: {
						size: 6,
						width: 1.5,
						fill: isDark ? '#191919' : '#ffffff'
					},
					y: false
				}
			: {
					show: false
				},
		scales: {
			x: { time: true },
			y: {
				auto: true,
				range: (u, dataMin, dataMax) => {
					const { timestamps, alignedRows, yMax, fullMinX, fullMaxX } = state;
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
				stroke: palette.textColor,
				font: palette.axisFont,
				ticks: { stroke: palette.tickColor, width: 1, size: 4 },
				grid: { stroke: palette.gridColor, width: 1, dash: palette.gridDash },
				values: (u, vals) => {
					const span = (u.scales.x.max ?? 0) - (u.scales.x.min ?? 0);
					return formatHktAxisTicks(vals, span);
				}
			},
			{
				stroke: palette.textColor,
				font: palette.axisFont,
				size: 58,
				ticks: { stroke: palette.tickColor, width: 1, size: 4 },
				grid: { stroke: palette.gridColor, width: 1, dash: palette.gridDash },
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
					const min = u.scales.x.min ?? state.fullMinX;
					const max = u.scales.x.max ?? state.fullMaxX;
					onZoomChange(min > state.fullMinX + 1 || max < state.fullMaxX - 1);
				}
			],
			drawAxes: drawAxesHooks,
			setCursor: [
				(u) => {
					if (!palette.showTooltip) {
						onHoverChange(null);
						return;
					}
					const { timestamps, alignedRows, seriesList, sourceMap, locale } = state;
					const idx = u.cursor.idx;
					const left = u.cursor.left;
					const top = u.cursor.top;

					if (idx == null || left == null || top == null || left < 0 || idx >= timestamps.length) {
						onHoverChange(null);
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
							name: resolveSourceLabel(meta ?? s.source, locale),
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

					onHoverChange({
						x: left,
						y: top,
						width: u.bbox.width / devicePixelRatio,
						timestamp: timestamps[idx],
						rows
					});
				}
			]
		}
	};

	function update(next: ChartDataUpdate): uPlot.AlignedData | null {
		const dataset = buildAlignedDataset(next.seriesList);
		if (dataset.timestamps.length === 0) return null;
		state.timestamps = dataset.timestamps;
		state.alignedRows = dataset.alignedRows;
		state.yMax = dataset.yMax;
		state.fullMinX = dataset.timestamps[0];
		state.fullMaxX = dataset.timestamps[dataset.timestamps.length - 1];
		state.history = next.history;
		state.seriesList = next.seriesList;
		state.sourceMap = next.sourceMap;
		state.locale = next.locale;
		return dataset.data;
	}

	return { opts, data: initial.data, update };
}
