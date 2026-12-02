import { en, type MessageKey } from './locales/en.js';
import { zhCN } from './locales/zh-CN.js';

export type Locale = 'en' | 'zh-CN';
export type { MessageKey };

export const LOCALES: Array<{ id: Locale; label: string }> = [
	{ id: 'en', label: 'English' },
	{ id: 'zh-CN', label: '简体中文' }
];

const MESSAGES: Record<Locale, Record<MessageKey, string>> = {
	en,
	'zh-CN': zhCN
};

const STORAGE_KEY = 'smokeping:locale';
const isBrowser = typeof window !== 'undefined';

function isLocale(value: string | null): value is Locale {
	return value === 'en' || value === 'zh-CN';
}

class I18nStore {
	locale = $state<Locale>('en');

	private apply(next: Locale) {
		if (!isBrowser) return;
		document.documentElement.lang = next;
	}

	init() {
		if (!isBrowser) return;
		const stored = localStorage.getItem(STORAGE_KEY);
		if (isLocale(stored)) {
			this.locale = stored;
		}
		this.apply(this.locale);
	}

	set(next: Locale) {
		this.locale = next;
		if (isBrowser) {
			localStorage.setItem(STORAGE_KEY, next);
		}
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
