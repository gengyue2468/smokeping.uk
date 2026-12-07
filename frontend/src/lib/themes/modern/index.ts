import type { ThemeBundle } from '../index.js';
import { MODERN_CHART_THEME } from './chart-theme.js';
import ModernChartView from './ModernChartView.svelte';
import ModernErrorView from './ModernErrorView.svelte';
import ModernGroupView from './ModernGroupView.svelte';
import ModernHome from './ModernHome.svelte';
import ModernPreview from './ModernPreview.svelte';
import ModernShell from './ModernShell.svelte';
import ModernTargetFallback from './ModernTargetFallback.svelte';
import ModernTargetView from './ModernTargetView.svelte';

export const modernTheme: ThemeBundle = {
	id: 'modern',
	labelKey: 'layout.uiModern',
	cmdLabelKey: 'cmd.uiModern',
	cmdDescKey: 'cmd.uiModernDesc',
	cmdKeywords: 'ui interface theme modern notion 界面 现代 风格',
	toastKey: 'toast.uiModern',
	pickerOrder: 1,
	chartTheme: MODERN_CHART_THEME,
	Shell: ModernShell,
	Home: ModernHome,
	TargetView: ModernTargetView,
	GroupView: ModernGroupView,
	ChartView: ModernChartView,
	TargetFallback: ModernTargetFallback,
	ErrorView: ModernErrorView,
	Preview: ModernPreview
};
