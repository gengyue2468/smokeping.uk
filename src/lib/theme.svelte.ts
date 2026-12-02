export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'theme';
const isBrowser = typeof window !== 'undefined';

function isThemeMode(value: string | null): value is ThemeMode {
	return value === 'light' || value === 'dark' || value === 'system';
}

function getSystemTheme(): ResolvedTheme {
	if (!isBrowser) return 'light';
	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(resolved: ResolvedTheme) {
	if (!isBrowser) return;
	document.documentElement.classList.toggle('dark', resolved === 'dark');
}

class ThemeState {
	mode = $state<ThemeMode>('system');
	system = $state<ResolvedTheme>('light');

	resolved = $derived<ResolvedTheme>(this.mode === 'system' ? this.system : this.mode);
	isDark = $derived(this.resolved === 'dark');

	init() {
		if (!isBrowser) return () => {};

		const stored = localStorage.getItem(STORAGE_KEY);
		this.mode = isThemeMode(stored) ? stored : 'system';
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
		this.mode = next;
		if (!isBrowser) return;
		if (next === 'system') {
			localStorage.removeItem(STORAGE_KEY);
		} else {
			localStorage.setItem(STORAGE_KEY, next);
		}
		applyTheme(this.resolved);
	}

	toggle() {
		this.set(this.resolved === 'dark' ? 'light' : 'dark');
	}
}

export const theme = new ThemeState();
