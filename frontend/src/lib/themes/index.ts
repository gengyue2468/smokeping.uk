import type { UiTheme } from '#lib/config/index.js';
import type { ThemeBundle, ThemeDescriptor, ThemeMeta } from './types.js';

export type { ThemeBundle, ThemeDescriptor, ThemeMeta };

/**
 * Lightweight central UI theme registry.
 * Theme code and preview components are dynamically imported on demand so
 * users only download the active theme bundle.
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
		load: () => import('./modern/index.js').then((m) => m.modernTheme),
		loadPreview: () => import('./modern/ModernPreview.svelte').then((m) => m.default)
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
		loadPreview: () => import('./legacy/LegacyPreview.svelte').then((m) => m.default)
	}
};

export const THEME_LIST: ThemeDescriptor[] = Object.values(THEMES).sort(
	(a, b) => a.pickerOrder - b.pickerOrder
);

export function getThemeDescriptor(uiTheme: UiTheme): ThemeDescriptor {
	return THEMES[uiTheme] ?? THEMES.modern;
}
