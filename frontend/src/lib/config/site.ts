import type { Locale, LocalizedText } from './locales/index.js';

export type UiTheme = 'modern' | 'legacy';

export const UI_THEMES: readonly UiTheme[] = ['modern', 'legacy'] as const;

export type BannerLinkIcon = 'globe' | 'github';

export interface BannerLink {
	id: string;
	icon: BannerLinkIcon;
	href: string;
	label: LocalizedText;
}

export interface SiteBannerConfig {
	enabled: boolean;
	text: LocalizedText;
	links: BannerLink[];
}

export interface SiteConfig {
	/** Site title shown in the top bar, browser <title>, search palette, and share popover. */
	title: string;
	/** IANA timezone used for all chart axes, tooltips, and timestamps. */
	timezone: string;
	/** Short timezone suffix displayed next to formatted timestamps and charts. */
	timezoneLabel: string;
	/** Preferred display order of ranking chart IDs; unknown chart IDs follow after these. */
	chartOrder: readonly string[];
	/** Optional top announcement / attribution banner. Set `enabled: false` to hide. */
	banner: SiteBannerConfig;
	/** Default persisted user preferences for first-time visitors. */
	defaults: {
		uiTheme: UiTheme;
		locale: Locale;
		theme: 'light' | 'dark' | 'system';
		font: 'mono' | 'sans' | 'serif';
		fullWidth: boolean;
		refreshInterval: 'off' | '30s' | '1m' | '5m';
		preferredSource: string;
		preferredRange: '3h' | '10h' | '30h' | '10d' | '360d';
	};
}

export const siteConfig: SiteConfig = {
	title: 'smokeping.uk',
	timezone: 'Asia/Hong_Kong',
	timezoneLabel: 'HKT',
	chartOrder: ['loss', 'median', 'max', 'stddev'],
	banner: {
		enabled: true,
		text: {
			en: 'Created and maintained by gengyue.',
			'zh-CN': '此页面由 gengyue 创建和维护。',
			'zh-TW': '此頁面由 gengyue 建立與維護。'
		},
		links: [
			{
				id: 'website',
				icon: 'globe',
				href: 'https://www.gengyue.dev/?utm_source=smokeping.uk',
				label: {
					en: 'Website',
					'zh-CN': '查看网站',
					'zh-TW': '查看網站'
				}
			},
			{
				id: 'github',
				icon: 'github',
				href: 'https://github.com/gengyue2468/smokeping.uk',
				label: {
					en: 'GitHub',
					'zh-CN': 'GitHub',
					'zh-TW': 'GitHub'
				}
			}
		]
	},
	defaults: {
		uiTheme: 'modern',
		locale: 'en',
		theme: 'system',
		font: 'mono',
		fullWidth: false,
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
