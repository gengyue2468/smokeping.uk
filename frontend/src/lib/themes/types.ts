import type { Component, Snippet } from 'svelte';
import type { ChartTheme } from '#lib/components/chart-engine.js';
import type { MessageKey, UiTheme } from '#lib/config/index.js';

export type ThemeViewKey =
	'Home' | 'TargetView' | 'GroupView' | 'ChartView' | 'TargetFallback' | 'ErrorView';

export interface ThemeViewPropsMap {
	Home: Record<string, never>;
	TargetView: { targetId: string };
	GroupView: { groupId: string };
	ChartView: Record<string, never>;
	TargetFallback: { mode: 'loading' | 'not-found'; targetId?: string };
	ErrorView: { status: number; pathname: string; message?: string };
}

export type ThemeViewLoaderMap = {
	[K in ThemeViewKey]: () => Promise<Component<ThemeViewPropsMap[K]>>;
};

export interface ThemeMeta {
	id: UiTheme;
	labelKey: MessageKey;
	cmdLabelKey: MessageKey;
	cmdDescKey: MessageKey;
	cmdKeywords: string;
	toastKey: MessageKey;
	pickerOrder: number;
	fullPageRefresh?: boolean;
}

export interface ThemeBundle {
	id: UiTheme;
	chartTheme: ChartTheme;
	Shell: Component<{ children: Snippet }>;
}

export interface ThemeDescriptor extends ThemeMeta {
	eager?: ThemeBundle;
	load: () => Promise<ThemeBundle>;
	loadPreview: () => Promise<Component>;
	views: ThemeViewLoaderMap;
}
