import type { Component, Snippet } from 'svelte';
import type { UiTheme } from '#lib/config/index.js';
import LegacyChartView from './legacy/LegacyChartView.svelte';
import LegacyGroupView from './legacy/LegacyGroupView.svelte';
import LegacyHome from './legacy/LegacyHome.svelte';
import LegacyShell from './legacy/LegacyShell.svelte';
import LegacyTargetView from './legacy/LegacyTargetView.svelte';
import ModernChartView from './modern/ModernChartView.svelte';
import ModernGroupView from './modern/ModernGroupView.svelte';
import ModernHome from './modern/ModernHome.svelte';
import ModernShell from './modern/ModernShell.svelte';
import ModernTargetView from './modern/ModernTargetView.svelte';

export interface ThemeBundle {
	Shell: Component<{ children: Snippet }>;
	Home: Component;
	TargetView: Component<{ targetId: string }>;
	GroupView: Component<{ groupId: string }>;
	ChartView: Component;
}

/**
 * Central UI theme registry.
 * Adding a new theme only requires adding a folder under `src/lib/themes/<name>/`
 * and registering its 5 view components here — routes dispatch automatically.
 */
export const THEMES: Record<UiTheme, ThemeBundle> = {
	modern: {
		Shell: ModernShell,
		Home: ModernHome,
		TargetView: ModernTargetView,
		GroupView: ModernGroupView,
		ChartView: ModernChartView
	},
	legacy: {
		Shell: LegacyShell,
		Home: LegacyHome,
		TargetView: LegacyTargetView,
		GroupView: LegacyGroupView,
		ChartView: LegacyChartView
	}
};

export function getThemeBundle(uiTheme: UiTheme): ThemeBundle {
	return THEMES[uiTheme] ?? THEMES.modern;
}
