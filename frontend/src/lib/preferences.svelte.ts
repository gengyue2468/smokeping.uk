import { appState, appStore, type FontStack } from './store.svelte.js';

export type { FontStack };

const isBrowser = typeof window !== 'undefined';

function applyFont(font: FontStack) {
	if (!isBrowser) return;
	document.documentElement.dataset.font = font;
}

class PreferencesStore {
	font = $derived<FontStack>(appState.state.font);
	fullWidth = $derived<boolean>(appState.state.fullWidth);
	containerClass = $derived(this.fullWidth ? 'max-w-none' : 'max-w-5xl');

	init() {
		applyFont(this.font);
	}

	setFont(next: FontStack) {
		appStore.getState().setFont(next);
		applyFont(next);
	}

	setFullWidth(next: boolean) {
		appStore.getState().setFullWidth(next);
	}

	toggleFullWidth() {
		appStore.getState().toggleFullWidth();
	}
}

export const preferences = new PreferencesStore();
