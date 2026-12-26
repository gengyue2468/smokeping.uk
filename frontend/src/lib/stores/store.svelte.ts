import { createJSONStorage, persist } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';
import { detectBrowserLocale, siteConfig, type Locale } from '../config/index.js';
import type { SmokepingRange } from '../api/smokeping.js';
import type { YScale } from '../utils/ui.js';

export type ThemeMode = 'light' | 'dark' | 'system';
export type RefreshInterval = 'off' | '30s' | '1m' | '5m';

interface AppPersistedState {
	theme: ThemeMode;
	locale: Locale;
	refreshInterval: RefreshInterval;
	sidebarOpen: boolean;
	preferredSource: string;
	preferredRange: SmokepingRange;
	preferredYScale: YScale;
}

interface AppStoreState extends AppPersistedState {
	setTheme: (next: ThemeMode) => void;
	setLocale: (next: Locale) => void;
	toggleSidebarOpen: () => void;
	setPreferredSource: (next: string) => void;
	setPreferredRange: (next: SmokepingRange) => void;
	setPreferredYScale: (next: YScale) => void;
}

const APP_STORAGE_KEY = 'smokeping:state';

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
			theme: siteConfig.defaults.theme,
			locale: detectBrowserLocale(siteConfig.defaults.locale),
			refreshInterval: siteConfig.defaults.refreshInterval,
			sidebarOpen: true,
			preferredSource: siteConfig.defaults.preferredSource,
			preferredRange: siteConfig.defaults.preferredRange,
			preferredYScale: 'zero',

			setTheme: (next) => set({ theme: next }),
			setLocale: (next) => set({ locale: next }),
			toggleSidebarOpen: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
			setPreferredSource: (next) => set({ preferredSource: next }),
			setPreferredRange: (next) => set({ preferredRange: next }),
			setPreferredYScale: (next) => set({ preferredYScale: next })
		}),
		{
			name: APP_STORAGE_KEY,
			version: 1,
			storage: createJSONStorage(() =>
				typeof window !== 'undefined' ? window.localStorage : memoryStorage
			),
			partialize: (state): AppPersistedState => ({
				theme: state.theme,
				locale: state.locale,
				refreshInterval: state.refreshInterval,
				sidebarOpen: state.sidebarOpen,
				preferredSource: state.preferredSource,
				preferredRange: state.preferredRange,
				preferredYScale: state.preferredYScale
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
