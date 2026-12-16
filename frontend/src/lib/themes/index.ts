import type { UiTheme } from '#lib/config/index.js';
import { modernTheme } from './modern/index.js';
import type {
	ThemeBundle,
	ThemeDescriptor,
	ThemeMeta,
	ThemeViewKey,
	ThemeViewLoaderMap,
	ThemeViewPropsMap
} from './types.js';

export type {
	ThemeBundle,
	ThemeDescriptor,
	ThemeMeta,
	ThemeViewKey,
	ThemeViewLoaderMap,
	ThemeViewPropsMap
};

/**
 * Lightweight central UI theme registry.
 * Theme shells, views, and previews are dynamically imported on demand so
 * users only download the active theme and the current route's view.
 */
export const THEMES: Record<UiTheme, ThemeDescriptor> = {
	modern: {
		id: 'modern',
		labelKey: 'layout.uiModern',
		cmdLabelKey: 'cmd.uiModern',
		cmdDescKey: 'cmd.uiModernDesc',
		cmdKeywords: 'ui interface theme modern notion 界面 现代 风格',
		toastKey: 'toast.uiModern',
		pickerOrder: 1,
		eager: modernTheme,
		load: () => Promise.resolve(modernTheme),
		loadPreview: () => import('./modern/ModernPreview.svelte').then((m) => m.default),
		views: {
			Home: () => import('./modern/ModernHome.svelte').then((m) => m.default),
			TargetView: () => import('./modern/ModernTargetView.svelte').then((m) => m.default),
			GroupView: () => import('./modern/ModernGroupView.svelte').then((m) => m.default),
			ChartView: () => import('./modern/ModernChartView.svelte').then((m) => m.default),
			TargetFallback: () => import('./modern/ModernTargetFallback.svelte').then((m) => m.default),
			ErrorView: () => import('./modern/ModernErrorView.svelte').then((m) => m.default)
		}
	},
	legacy: {
		id: 'legacy',
		labelKey: 'layout.uiLegacy',
		cmdLabelKey: 'cmd.uiLegacy',
		cmdDescKey: 'cmd.uiLegacyDesc',
		cmdKeywords: 'ui interface theme legacy classic old web smokeping 界面 经典 老式',
		toastKey: 'toast.uiLegacy',
		pickerOrder: 0,
		fullPageRefresh: true,
		load: () => import('./legacy/index.js').then((m) => m.legacyTheme),
		loadPreview: () => import('./legacy/LegacyPreview.svelte').then((m) => m.default),
		views: {
			Home: () => import('./legacy/LegacyHome.svelte').then((m) => m.default),
			TargetView: () => import('./legacy/LegacyTargetView.svelte').then((m) => m.default),
			GroupView: () => import('./legacy/LegacyGroupView.svelte').then((m) => m.default),
			ChartView: () => import('./legacy/LegacyChartView.svelte').then((m) => m.default),
			TargetFallback: () => import('./legacy/LegacyTargetFallback.svelte').then((m) => m.default),
			ErrorView: () => import('./legacy/LegacyErrorView.svelte').then((m) => m.default)
		}
	}
};

export const THEME_LIST: ThemeDescriptor[] = Object.values(THEMES).sort(
	(a, b) => a.pickerOrder - b.pickerOrder
);

export function getThemeDescriptor(uiTheme: UiTheme): ThemeDescriptor {
	return THEMES[uiTheme] ?? THEMES.modern;
}
