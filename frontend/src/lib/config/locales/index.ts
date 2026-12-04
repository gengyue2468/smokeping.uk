import { en, type MessageKey } from './en.js';
import { zhCN } from './zh-CN.js';
import { zhTW } from './zh-TW.js';

export type Locale = 'en' | 'zh-CN' | 'zh-TW';
export type { MessageKey };

export type LocalizedText = Partial<Record<Locale, string>>;

export const LOCALES: Array<{ id: Locale; label: string }> = [
	{ id: 'en', label: 'English' },
	{ id: 'zh-TW', label: '正體中文' },
	{ id: 'zh-CN', label: '简体中文' }
];

export const MESSAGES: Record<Locale, Record<MessageKey, string>> = {
	en,
	'zh-CN': zhCN,
	'zh-TW': zhTW
};

export function pickLocalized(
	map: LocalizedText | undefined,
	locale: Locale,
	fallback: string
): string {
	return map?.[locale] ?? map?.en ?? fallback;
}

/**
 * Sniff the visitor's preferred browser language on first visit:
 * - `zh-TW` / `zh-HK` / `zh-MO` / `zh-Hant*` -> `'zh-TW'`
 * - Any other `zh` / `zh-*` -> `'zh-CN'`
 * - `en` / `en-*` or anything else -> `fallback` (defaults to `'en'`)
 */
export function detectBrowserLocale(fallback: Locale = 'en'): Locale {
	if (typeof navigator === 'undefined') return fallback;

	const candidates: readonly string[] =
		Array.isArray(navigator.languages) && navigator.languages.length > 0
			? (navigator.languages as readonly string[])
			: navigator.language
				? [navigator.language]
				: [];

	for (const raw of candidates) {
		const tag = raw.trim().toLowerCase();
		if (!tag) continue;
		if (tag === 'en' || tag.startsWith('en-')) return 'en';
		if (tag === 'zh' || tag.startsWith('zh-')) {
			if (
				tag.includes('hant') ||
				tag.startsWith('zh-tw') ||
				tag.startsWith('zh-hk') ||
				tag.startsWith('zh-mo')
			) {
				return 'zh-TW';
			}
			return 'zh-CN';
		}
	}

	return fallback;
}
