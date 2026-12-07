import type uPlot from 'uplot';
import type { ChartTheme } from '#lib/components/chart-engine.js';

function drawRrdAxesOverlay(u: uPlot) {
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
	ctx.beginPath();
	ctx.moveTo(left, top - 8 * dpr);
	ctx.lineTo(left - a, top - 2 * dpr);
	ctx.lineTo(left + a, top - 2 * dpr);
	ctx.closePath();
	ctx.fill();

	ctx.beginPath();
	ctx.moveTo(right + 8 * dpr, bottom);
	ctx.lineTo(right + 2 * dpr, bottom - a);
	ctx.lineTo(right + 2 * dpr, bottom + a);
	ctx.closePath();
	ctx.fill();
	ctx.restore();
}

export const LEGACY_CHART_THEME: ChartTheme = {
	resolve: () => ({
		isDark: false,
		axisFont: "10px 'Courier New', Courier, monospace",
		textColor: '#222222',
		gridColor: 'rgba(195, 45, 45, 0.34)',
		tickColor: '#555555',
		cursorColor: 'rgba(136, 24, 24, 0.45)',
		smokeRgb: '80, 80, 80',
		gridDash: [1, 2],
		stepped: true,
		strokeWidth: () => 1.4,
		showTooltip: false,
		drawAxesOverlay: drawRrdAxesOverlay
	})
};
