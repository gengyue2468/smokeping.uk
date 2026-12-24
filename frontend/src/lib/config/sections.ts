import { MESSAGES, type Locale, type LocalizedText } from './locales/index.js';

export type NavIconKind =
	'home' | 'chart' | 'server' | 'network' | 'globe' | 'layers' | 'cloud' | 'folder';

export interface SectionAdapter {
	/** Icon rendered in the sidebar quick-nav bar. */
	icon?: NavIconKind;
	/** Optional localized display label; falls back to backend menu/title when omitted. */
	labels?: LocalizedText;
	/** Optional compact label shown inside the active sidebar pill & KPI breakdown. */
	shortLabels?: LocalizedText;
}

export interface NavDisplayInfo {
	label: string;
	shortLabel: string;
	icon: NavIconKind;
}

/**
 * Optional frontend overrides for top-level Smokeping sections.
 * Keys are matched case-insensitively against `target.id` with separators stripped.
 * Removing or omitting an entry falls back seamlessly to backend names + heuristic icons.
 */
export const SECTION_ADAPTERS: Record<string, SectionAdapter> = {
	servers: {
		icon: 'server',
		labels: { en: 'Servers', 'zh-CN': '服务器', 'zh-TW': '伺服器' },
		shortLabels: { en: 'Servers', 'zh-CN': '服务器', 'zh-TW': '伺服器' }
	},
	chinanetworks: {
		icon: 'network',
		labels: {
			en: 'China Mainland Networks',
			'zh-CN': '中国大陆网络',
			'zh-TW': '中國大陸網路'
		},
		shortLabels: { en: 'CN Net', 'zh-CN': '大陆网络', 'zh-TW': '大陸網路' }
	},
	publicdns: {
		icon: 'globe',
		labels: { en: 'Public DNS', 'zh-CN': '公共 DNS', 'zh-TW': '公共 DNS' },
		shortLabels: { en: 'DNS', 'zh-CN': 'DNS', 'zh-TW': 'DNS' }
	},
	nameservers: {
		icon: 'layers',
		labels: { en: 'Nameservers', 'zh-CN': '名称服务器', 'zh-TW': '名稱伺服器' },
		shortLabels: { en: 'NS', 'zh-CN': 'NS', 'zh-TW': 'NS' }
	}
};

/**
 * Optional frontend i18n overrides for nested groups / subgroups.
 * Keys are matched case-insensitively against full group IDs (e.g. `Servers.AsiaPacific`).
 * Any unconfigured group automatically uses the backend `menu` / `title`.
 */
export const GROUP_LABELS: Record<string, LocalizedText> = {
	'servers.asiapacific': { 'zh-CN': '亚太地区', 'zh-TW': '亞太地區' },
	'servers.europe': { 'zh-CN': '欧洲', 'zh-TW': '歐洲' },
	'servers.northamerica': { 'zh-CN': '北美', 'zh-TW': '北美' },
	'nameservers.cloudflare': {
		'zh-CN': 'Cloudflare 名称服务器',
		'zh-TW': 'Cloudflare 名稱伺服器'
	},
	'nameservers.bunny': { 'zh-CN': 'Bunny 名称服务器', 'zh-TW': 'Bunny 名稱伺服器' },
	'nameservers.custom': { 'zh-CN': '自定义名称服务器', 'zh-TW': '自訂名稱伺服器' }
};

/**
 * Optional frontend i18n overrides for leaf target display names.
 * Keys are matched case-insensitively against full target IDs (e.g. `ChinaNetworks.ShanghaiTelecom`).
 * Any `[brand]` prefix in the backend label is preserved automatically so brand icons still render.
 */
export const TARGET_LABELS: Record<string, LocalizedText> = {
	'chinanetworks.beijingcernet': {
		'zh-CN': '北京教育和科研计算机网 (TCP)',
		'zh-TW': '北京教育和科研計算機網 (TCP)'
	},
	'chinanetworks.hubeicernet': {
		'zh-CN': '湖北教育和科研计算机网 (TCP)',
		'zh-TW': '湖北教育和科研計算機網 (TCP)'
	},
	'chinanetworks.shanghaitelecom': { 'zh-CN': '上海电信 (TCP)', 'zh-TW': '上海電信 (TCP)' },
	'chinanetworks.shanghaiunicom': { 'zh-CN': '上海联通 (TCP)', 'zh-TW': '上海聯通 (TCP)' },
	'chinanetworks.shanghaimobile': { 'zh-CN': '上海移动 (TCP)', 'zh-TW': '上海移動 (TCP)' },
	'chinanetworks.hubeitelecom': { 'zh-CN': '湖北电信 (TCP)', 'zh-TW': '湖北電信 (TCP)' },
	'chinanetworks.hubeiunicom': { 'zh-CN': '湖北联通 (TCP)', 'zh-TW': '湖北聯通 (TCP)' },
	'chinanetworks.hubeimobile': { 'zh-CN': '湖北移动 (TCP)', 'zh-TW': '湖北移動 (TCP)' },
	'chinanetworks.shandongtelecom': { 'zh-CN': '山东电信 (TCP)', 'zh-TW': '山東電信 (TCP)' },
	'chinanetworks.shandongunicom': { 'zh-CN': '山东联通 (TCP)', 'zh-TW': '山東聯通 (TCP)' },
	'chinanetworks.shandongmobile': { 'zh-CN': '山东移动 (TCP)', 'zh-TW': '山東移動 (TCP)' }
};

/**
 * Optional frontend i18n overrides for ranking chart titles by chart ID.
 * Any unconfigured chart automatically uses the backend `title` / `menu`.
 */
export const CHART_LABELS: Record<string, LocalizedText> = {
	loss: { 'zh-CN': '丢包率排行', 'zh-TW': '遺失率排行' },
	median: { 'zh-CN': '中位延迟排行', 'zh-TW': '中位延遲排行' },
	max: { 'zh-CN': '最大延迟排行', 'zh-TW': '最大延遲排行' },
	stddev: { 'zh-CN': '延迟抖动排行', 'zh-TW': '延遲抖動排行' }
};

/**
 * Optional frontend i18n overrides for probe / source display names.
 * Matched case-insensitively against `source.id` first, then `source.name`.
 * Any unconfigured probe automatically uses the backend `source.name`.
 */
export const SOURCE_LABELS: Record<string, LocalizedText> = {
	shanghai: { 'zh-CN': '上海', 'zh-TW': '上海' },
	wuhan: { 'zh-CN': '武汉', 'zh-TW': '武漢' },
	'hong kong': { 'zh-CN': '香港', 'zh-TW': '香港' },
	singapore: { 'zh-CN': '新加坡', 'zh-TW': '新加坡' },
	'singapore premium': { 'zh-CN': '新加坡优化', 'zh-TW': '新加坡優化' },
	tokyo: { 'zh-CN': '东京', 'zh-TW': '東京' },
	'san jose': { 'zh-CN': '圣何塞', 'zh-TW': '聖荷西' },
	montreal: { 'zh-CN': '蒙特利尔', 'zh-TW': '蒙特婁' },
	frankfurt: { 'zh-CN': '法兰克福', 'zh-TW': '法蘭克福' },
	'frankfurt premium': { 'zh-CN': '法兰克福优化', 'zh-TW': '法蘭克福優化' },
	nuremberg: { 'zh-CN': '纽伦堡', 'zh-TW': '紐倫堡' },
	stockholm: { 'zh-CN': '斯德哥尔摩', 'zh-TW': '斯德哥爾摩' }
};

/**
 * Heuristic icon matchers for arbitrary top-level sections from any Smokeping config.
 * Evaluated in order against normalized `id`, `label`, and `title`.
 */
export const NAV_ICON_MATCHERS: Array<{ pattern: RegExp; icon: NavIconKind }> = [
	{
		pattern:
			/\b(server|servers|node|nodes|host|hosts|vps|vm|vms|infra|compute|cluster|machine)s?\b/i,
		icon: 'server'
	},
	{
		pattern:
			/\b(nameserver|nameservers|ns|service|services|stack|zone|zones|domain|domains|app|apps)\b/i,
		icon: 'layers'
	},
	{
		pattern: /\b(network|networks|isp|transit|peering|wan|routing|backbone|telecom|carrier)s?\b/i,
		icon: 'network'
	},
	{
		pattern: /\b(dns|resolver|global|world|internet|cdn|edge)\b/i,
		icon: 'globe'
	},
	{
		pattern: /\b(cloud|aws|gcp|azure|cloudflare|alibaba|tencent)\b/i,
		icon: 'cloud'
	}
];

function normalizeSectionKey(id: string): string {
	return id.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeGroupKey(id: string): string {
	return id.toLowerCase();
}

function compactShortLabel(label: string): string {
	const trimmed = label.trim();
	if (trimmed.length <= 10) return trimmed;
	const firstWord = trimmed.split(/\s+/)[0] ?? trimmed;
	if (firstWord.length >= 2 && firstWord.length <= 10) return firstWord;
	return `${trimmed.slice(0, 9)}…`;
}

export function resolveNavIcon(input: { id: string; label?: string; title?: string }): NavIconKind {
	if (input.id === 'home') return 'home';
	if (input.id === 'chart') return 'chart';

	const override = SECTION_ADAPTERS[normalizeSectionKey(input.id)];
	if (override?.icon) return override.icon;

	const haystack = [input.id, input.label, input.title].filter(Boolean).join(' ');
	for (const matcher of NAV_ICON_MATCHERS) {
		if (matcher.pattern.test(haystack)) {
			return matcher.icon;
		}
	}

	return 'folder';
}

export function resolveNavDisplay(
	item: { id: string; label: string; title?: string; icon?: NavIconKind },
	locale: Locale
): NavDisplayInfo {
	if (item.id === 'home') {
		const label = MESSAGES[locale]?.['sidebar.navHome'] ?? MESSAGES.en['sidebar.navHome'];
		return { label, shortLabel: label, icon: 'home' };
	}
	if (item.id === 'chart') {
		const label = MESSAGES[locale]?.['sidebar.navChart'] ?? MESSAGES.en['sidebar.navChart'];
		return { label, shortLabel: label, icon: 'chart' };
	}

	const override = SECTION_ADAPTERS[normalizeSectionKey(item.id)];
	const label = override?.labels?.[locale] ?? item.label;
	const shortLabel = override?.shortLabels?.[locale] ?? compactShortLabel(label);
	const icon = item.icon ?? resolveNavIcon(item);

	return { label, shortLabel, icon };
}

export function resolveGroupLabel(groupId: string, fallbackLabel: string, locale: Locale): string {
	const groupOverride = GROUP_LABELS[normalizeGroupKey(groupId)]?.[locale];
	if (groupOverride) return groupOverride;

	if (!groupId.includes('.')) {
		const sectionOverride = SECTION_ADAPTERS[normalizeSectionKey(groupId)]?.labels?.[locale];
		if (sectionOverride) return sectionOverride;
	}

	return fallbackLabel;
}

export function resolveTargetLabel(
	targetId: string,
	fallbackLabel: string,
	locale: Locale
): string {
	const localized = TARGET_LABELS[targetId.toLowerCase()]?.[locale];
	if (!localized) return fallbackLabel;
	const prefixMatch = /^(\[[a-z0-9_-]+\]\s*)/i.exec(fallbackLabel);
	return prefixMatch ? `${prefixMatch[1]}${localized}` : localized;
}

export function resolveChartLabel(chartId: string, fallbackLabel: string, locale: Locale): string {
	return CHART_LABELS[chartId.toLowerCase()]?.[locale] ?? fallbackLabel;
}

export function resolveSourceLabel(
	source: { id: string; name?: string } | string,
	locale: Locale
): string {
	if (typeof source === 'string') {
		return SOURCE_LABELS[source.toLowerCase()]?.[locale] ?? source;
	}
	const byId = SOURCE_LABELS[source.id.toLowerCase()]?.[locale];
	if (byId) return byId;
	if (source.name) {
		const byName = SOURCE_LABELS[source.name.toLowerCase()]?.[locale];
		if (byName) return byName;
		return source.name;
	}
	return source.id;
}
