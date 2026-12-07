import type { Component, Snippet } from 'svelte';
import type { ChartTheme } from '#lib/components/chart-engine.js';
import type { MessageKey, UiTheme } from '#lib/config/index.js';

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
	Home: Component;
	TargetView: Component<{ targetId: string }>;
	GroupView: Component<{ groupId: string }>;
	ChartView: Component;
	TargetFallback: Component<{ mode: 'loading' | 'not-found'; targetId?: string }>;
	ErrorView: Component<{ status: number; pathname: string; message?: string }>;
}

export interface ThemeDescriptor extends ThemeMeta {
	load: () => Promise<ThemeBundle>;
	loadPreview: () => Promise<Component>;
}
