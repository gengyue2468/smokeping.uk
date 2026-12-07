import type { ChartTheme } from '#lib/components/chart-engine.js';

export const MODERN_CHART_THEME: ChartTheme = {
	resolve: ({ isDark, fontStack }) => {
		const gridColor = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(55, 53, 47, 0.07)';
		return {
			isDark,
			axisFont:
				fontStack === 'sans'
					? "11px 'IBM Plex Sans', sans-serif"
					: fontStack === 'serif'
						? "11px 'IBM Plex Serif', serif"
						: "11px 'IBM Plex Mono', monospace",
			textColor: isDark ? 'rgba(255, 255, 255, 0.54)' : 'rgba(55, 53, 47, 0.58)',
			gridColor,
			tickColor: gridColor,
			cursorColor: isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(55, 53, 47, 0.22)',
			smokeRgb: isDark ? '210, 214, 224' : '55, 53, 47',
			stepped: false,
			strokeWidth: (singleMode) => (singleMode ? 1.75 : 1.5),
			showTooltip: true
		};
	}
};
