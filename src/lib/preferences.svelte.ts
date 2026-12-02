export type FontStack = 'mono' | 'sans' | 'serif';

const FONT_KEY = 'smokeping:font';
const WIDTH_KEY = 'smokeping:fullWidth';
const isBrowser = typeof window !== 'undefined';

function isFontStack(value: string | null): value is FontStack {
	return value === 'mono' || value === 'sans' || value === 'serif';
}

function applyFont(font: FontStack) {
	if (!isBrowser) return;
	document.documentElement.dataset.font = font;
}

class PreferencesStore {
	font = $state<FontStack>('mono');
	fullWidth = $state(false);

	containerClass = $derived(this.fullWidth ? 'max-w-none' : 'max-w-5xl');

	init() {
		if (!isBrowser) return;
		const storedFont = localStorage.getItem(FONT_KEY);
		this.font = isFontStack(storedFont) ? storedFont : 'mono';
		applyFont(this.font);

		this.fullWidth = localStorage.getItem(WIDTH_KEY) === '1';
	}

	setFont(next: FontStack) {
		this.font = next;
		if (!isBrowser) return;
		localStorage.setItem(FONT_KEY, next);
		applyFont(next);
	}

	setFullWidth(next: boolean) {
		this.fullWidth = next;
		if (!isBrowser) return;
		if (next) {
			localStorage.setItem(WIDTH_KEY, '1');
		} else {
			localStorage.removeItem(WIDTH_KEY);
		}
	}

	toggleFullWidth() {
		this.setFullWidth(!this.fullWidth);
	}
}

export const preferences = new PreferencesStore();
