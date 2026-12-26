import type { Locale } from './locales/index.js';

interface SiteConfig {
	/** Site title shown in the sidebar brand and browser <title>. */
	title: string;
	/** Meta description used by search engines and social previews. */
	description: string;
	/** IANA timezone used for all chart axes, tooltips, and timestamps. */
	timezone: string;
	/** Short timezone suffix displayed next to formatted timestamps and charts. */
	timezoneLabel: string;
	/** Preferred display order of ranking chart IDs; unknown chart IDs follow after these. */
	chartOrder: readonly string[];
	/** Default persisted user preferences for first-time visitors. */
	defaults: {
		locale: Locale;
		theme: 'light' | 'dark' | 'system';
		refreshInterval: 'off' | '30s' | '1m' | '5m';
		preferredSource: string;
		preferredRange: '3h' | '10h' | '30h' | '10d' | '360d';
	};
}

export const siteConfig: SiteConfig = {
	title: 'smokeping.uk',
	description: 'Real-time network latency and packet loss monitor powered by SmokePing.',
	timezone: 'Asia/Hong_Kong',
	timezoneLabel: 'HKT',
	chartOrder: ['loss', 'median', 'max', 'stddev'],
	defaults: {
		locale: 'en',
		theme: 'system',
		refreshInterval: '5m',
		preferredSource: 'all',
		preferredRange: '3h'
	}
};

export function compareChartIds(a: string, b: string): number {
	const ia = siteConfig.chartOrder.indexOf(a);
	const ib = siteConfig.chartOrder.indexOf(b);
	return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
}
