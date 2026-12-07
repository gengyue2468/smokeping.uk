import type { Component, Snippet } from 'svelte';
import type { ChartTheme } from '#lib/components/chart-engine.js';
import type { MessageKey, UiTheme } from '#lib/config/index.js';
import { legacyTheme } from './legacy/index.js';
import { modernTheme } from './modern/index.js';

export interface ThemeBundle {
	id: UiTheme;
	labelKey: MessageKey;
	cmdLabelKey: MessageKey;
	cmdDescKey: MessageKey;
	cmdKeywords: string;
	toastKey: MessageKey;
	pickerOrder: number;
	chartTheme: ChartTheme;
	Shell: Component<{ children: Snippet }>;
	Home: Component;
	TargetView: Component<{ targetId: string }>;
	GroupView: Component<{ groupId: string }>;
	ChartView: Component;
	TargetFallback: Component<{ mode: 'loading' | 'not-found'; targetId?: string }>;
	ErrorView: Component<{ status: number; pathname: string; message?: string }>;
	Preview: Component;
}

/**
 * Central UI theme registry.
 * Adding a new theme only requires adding a self-contained folder under
 * `src/lib/themes/<name>/` and registering its bundle here — routes,
 * chart engine, theme picker, and command palette all dispatch automatically.
 */
export const THEMES: Record<UiTheme, ThemeBundle> = {
	modern: modernTheme,
	legacy: legacyTheme
};

export const THEME_LIST: ThemeBundle[] = Object.values(THEMES).sort(
	(a, b) => a.pickerOrder - b.pickerOrder
);

export function getThemeBundle(uiTheme: UiTheme): ThemeBundle {
	return THEMES[uiTheme] ?? THEMES.modern;
}
