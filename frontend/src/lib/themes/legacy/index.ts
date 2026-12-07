import type { ThemeBundle } from '../types.js';
import { LEGACY_CHART_THEME } from './chart-theme.js';
import LegacyChartView from './LegacyChartView.svelte';
import LegacyErrorView from './LegacyErrorView.svelte';
import LegacyGroupView from './LegacyGroupView.svelte';
import LegacyHome from './LegacyHome.svelte';
import LegacyShell from './LegacyShell.svelte';
import LegacyTargetFallback from './LegacyTargetFallback.svelte';
import LegacyTargetView from './LegacyTargetView.svelte';

export const legacyTheme: ThemeBundle = {
	id: 'legacy',
	chartTheme: LEGACY_CHART_THEME,
	Shell: LegacyShell,
	Home: LegacyHome,
	TargetView: LegacyTargetView,
	GroupView: LegacyGroupView,
	ChartView: LegacyChartView,
	TargetFallback: LegacyTargetFallback,
	ErrorView: LegacyErrorView
};
