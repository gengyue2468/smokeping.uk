import type { ThemeBundle } from '../types.js';
import { MODERN_CHART_THEME } from './chart-theme.js';
import ModernChartView from './ModernChartView.svelte';
import ModernErrorView from './ModernErrorView.svelte';
import ModernGroupView from './ModernGroupView.svelte';
import ModernHome from './ModernHome.svelte';
import ModernShell from './ModernShell.svelte';
import ModernTargetFallback from './ModernTargetFallback.svelte';
import ModernTargetView from './ModernTargetView.svelte';

export const modernTheme: ThemeBundle = {
	id: 'modern',
	chartTheme: MODERN_CHART_THEME,
	Shell: ModernShell,
	Home: ModernHome,
	TargetView: ModernTargetView,
	GroupView: ModernGroupView,
	ChartView: ModernChartView,
	TargetFallback: ModernTargetFallback,
	ErrorView: ModernErrorView
};
