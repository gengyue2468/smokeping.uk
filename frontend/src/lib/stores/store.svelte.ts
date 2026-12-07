import { createJSONStorage, persist } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';
import { detectBrowserLocale, siteConfig, type Locale, type UiTheme } from '../config/index.js';
import type { SmokepingRange } from '../api/smokeping.js';

export type ThemeMode = 'light' | 'dark' | 'system';
export type FontStack = 'mono' | 'sans' | 'serif';
export type { Locale, UiTheme };
export type RefreshInterval = 'off' | '30s' | '1m' | '5m';

export interface AppPersistedState {
	uiTheme: UiTheme;
	uiThemeChosen: boolean;
	theme: ThemeMode;
	font: FontStack;
	fullWidth: boolean;
	locale: Locale;
	refreshInterval: RefreshInterval;
	sidebarOpen: boolean;
	collapsedGroups: Record<string, boolean>;
	preferredSource: string;
	preferredRange: SmokepingRange;
}

export interface AppStoreState extends AppPersistedState {
	setUiTheme: (next: UiTheme) => void;
	confirmUiTheme: (next: UiTheme) => void;
	setTheme: (next: ThemeMode) => void;
	setFont: (next: FontStack) => void;
	setFullWidth: (next: boolean) => void;
	toggleFullWidth: () => void;
	setLocale: (next: Locale) => void;
	setRefreshInterval: (next: RefreshInterval) => void;
	setSidebarOpen: (next: boolean) => void;
	toggleSidebarOpen: () => void;
	toggleGroupCollapsed: (groupId: string) => void;
	setPreferredSource: (next: string) => void;
	setPreferredRange: (next: SmokepingRange) => void;
}

export const APP_STORAGE_KEY = 'smokeping:state';

const memoryStorage: Storage = {
	length: 0,
	clear() {},
	getItem() {
		return null;
	},
	key() {
		return null;
	},
	removeItem() {},
	setItem() {}
};

export const appStore = createStore<AppStoreState>()(
	persist(
		(set) => ({
			uiTheme: siteConfig.defaults.uiTheme,
			uiThemeChosen: false,
			theme: siteConfig.defaults.theme,
			font: siteConfig.defaults.font,
			fullWidth: siteConfig.defaults.fullWidth,
			locale: detectBrowserLocale(siteConfig.defaults.locale),
			refreshInterval: siteConfig.defaults.refreshInterval,
			sidebarOpen: true,
			collapsedGroups: {},
			preferredSource: siteConfig.defaults.preferredSource,
			preferredRange: siteConfig.defaults.preferredRange,

			setUiTheme: (next) => set({ uiTheme: next, uiThemeChosen: true }),
			confirmUiTheme: (next) => set({ uiTheme: next, uiThemeChosen: true }),
			setTheme: (next) => set({ theme: next }),
			setFont: (next) => set({ font: next }),
			setFullWidth: (next) => set({ fullWidth: next }),
			toggleFullWidth: () => set((s) => ({ fullWidth: !s.fullWidth })),
			setLocale: (next) => set({ locale: next }),
			setRefreshInterval: (next) => set({ refreshInterval: next }),
			setSidebarOpen: (next) => set({ sidebarOpen: next }),
			toggleSidebarOpen: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
			toggleGroupCollapsed: (groupId) =>
				set((s) => ({
					collapsedGroups: {
						...s.collapsedGroups,
						[groupId]: !s.collapsedGroups[groupId]
					}
				})),
			setPreferredSource: (next) => set({ preferredSource: next }),
			setPreferredRange: (next) => set({ preferredRange: next })
		}),
		{
			name: APP_STORAGE_KEY,
			version: 1,
			storage: createJSONStorage(() =>
				typeof window !== 'undefined' ? window.localStorage : memoryStorage
			),
			partialize: (state): AppPersistedState => ({
				uiTheme: state.uiTheme,
				uiThemeChosen: state.uiThemeChosen,
				theme: state.theme,
				font: state.font,
				fullWidth: state.fullWidth,
				locale: state.locale,
				refreshInterval: state.refreshInterval,
				sidebarOpen: state.sidebarOpen,
				collapsedGroups: state.collapsedGroups,
				preferredSource: state.preferredSource,
				preferredRange: state.preferredRange
			})
		}
	)
);

class ReactiveAppState {
	state = $state<AppStoreState>(appStore.getState());

	constructor() {
		appStore.subscribe((next) => {
			this.state = next;
		});
	}
}

export const appState = new ReactiveAppState();
