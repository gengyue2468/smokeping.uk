import { LOCALES, MESSAGES, type Locale, type MessageKey } from '../config/index.js';
import { appState, appStore } from './store.svelte.js';

export { LOCALES, type Locale, type MessageKey };

const isBrowser = typeof window !== 'undefined';

class I18nStore {
	locale = $derived<Locale>(appState.state.locale);

	private apply(next: Locale) {
		if (!isBrowser) return;
		document.documentElement.lang = next;
	}

	init() {
		this.apply(this.locale);
	}

	set(next: Locale) {
		appStore.getState().setLocale(next);
		this.apply(next);
	}

	t(key: MessageKey, params?: Record<string, string | number>): string {
		let template = MESSAGES[this.locale]?.[key] ?? MESSAGES.en[key] ?? key;
		if (params) {
			for (const [k, v] of Object.entries(params)) {
				template = template.replaceAll(`{${k}}`, String(v));
			}
		}
		return template;
	}
}

export const i18n = new I18nStore();

export function t(key: MessageKey, params?: Record<string, string | number>): string {
	return i18n.t(key, params);
}
