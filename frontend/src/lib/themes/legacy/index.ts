import type { ThemeBundle } from '../index.js';
import { LEGACY_CHART_THEME } from './chart-theme.js';
import LegacyChartView from './LegacyChartView.svelte';
import LegacyErrorView from './LegacyErrorView.svelte';
import LegacyGroupView from './LegacyGroupView.svelte';
import LegacyHome from './LegacyHome.svelte';
import LegacyPreview from './LegacyPreview.svelte';
import LegacyShell from './LegacyShell.svelte';
import LegacyTargetFallback from './LegacyTargetFallback.svelte';
import LegacyTargetView from './LegacyTargetView.svelte';

export const legacyTheme: ThemeBundle = {
	id: 'legacy',
	labelKey: 'layout.uiLegacy',
	cmdLabelKey: 'cmd.uiLegacy',
	cmdDescKey: 'cmd.uiLegacyDesc',
	cmdKeywords: 'ui interface theme legacy classic old web smokeping 界面 经典 老式',
	toastKey: 'toast.uiLegacy',
	pickerOrder: 0,
	chartTheme: LEGACY_CHART_THEME,
	Shell: LegacyShell,
	Home: LegacyHome,
	TargetView: LegacyTargetView,
	GroupView: LegacyGroupView,
	ChartView: LegacyChartView,
	TargetFallback: LegacyTargetFallback,
	ErrorView: LegacyErrorView,
	Preview: LegacyPreview
};
