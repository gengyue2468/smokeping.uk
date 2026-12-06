import { appState, appStore, type FontStack, type UiTheme } from './store.svelte.js';

export type { FontStack, UiTheme };

const isBrowser = typeof window !== 'undefined';

function applyFont(font: FontStack) {
	if (!isBrowser) return;
	document.documentElement.dataset.font = font;
}

function applyUiTheme(uiTheme: UiTheme) {
	if (!isBrowser) return;
	document.documentElement.dataset.ui = uiTheme;
}

class PreferencesStore {
	uiTheme = $derived<UiTheme>(appState.state.uiTheme);
	uiThemeChosen = $derived<boolean>(appState.state.uiThemeChosen);
	isLegacy = $derived<boolean>(this.uiTheme === 'legacy');
	font = $derived<FontStack>(appState.state.font);
	fullWidth = $derived<boolean>(appState.state.fullWidth);
	containerClass = $derived(this.fullWidth ? 'max-w-none' : 'max-w-5xl');

	init() {
		applyFont(this.font);
		applyUiTheme(this.uiTheme);
	}

	setUiTheme(next: UiTheme) {
		appStore.getState().setUiTheme(next);
		applyUiTheme(next);
	}

	confirmUiTheme(next: UiTheme) {
		appStore.getState().confirmUiTheme(next);
		applyUiTheme(next);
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
