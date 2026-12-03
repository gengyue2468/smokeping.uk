import { appState, appStore, type ThemeMode } from './store.svelte.js';

export type { ThemeMode };
export type ResolvedTheme = 'light' | 'dark';

const isBrowser = typeof window !== 'undefined';

function getSystemTheme(): ResolvedTheme {
	if (!isBrowser) return 'light';
	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(resolved: ResolvedTheme) {
	if (!isBrowser) return;
	document.documentElement.classList.toggle('dark', resolved === 'dark');
}

class ThemeState {
	system = $state<ResolvedTheme>(getSystemTheme());

	mode = $derived<ThemeMode>(appState.state.theme);
	resolved = $derived<ResolvedTheme>(this.mode === 'system' ? this.system : this.mode);
	isDark = $derived(this.resolved === 'dark');

	init() {
		if (!isBrowser) return () => {};

		this.system = getSystemTheme();
		applyTheme(this.resolved);

		const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
		const handleChange = (event: MediaQueryListEvent) => {
			this.system = event.matches ? 'dark' : 'light';
			if (this.mode === 'system') {
				applyTheme(this.system);
			}
		};

		mediaQuery.addEventListener('change', handleChange);
		return () => mediaQuery.removeEventListener('change', handleChange);
	}

	set(next: ThemeMode) {
		appStore.getState().setTheme(next);
		applyTheme(next === 'system' ? this.system : next);
	}

	toggle() {
		this.set(this.resolved === 'dark' ? 'light' : 'dark');
	}
}

export const theme = new ThemeState();
