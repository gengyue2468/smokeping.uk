import {
	resolveChartLabel,
	resolveGroupLabel,
	resolveTargetLabel,
	type Locale
} from '../config/index.js';
import { i18n, t } from '../stores/i18n.svelte.js';
import { preferences } from '../stores/preferences.svelte.js';
import { smokepingStore } from '../stores/smokeping.svelte.js';
import { theme } from '../stores/theme.svelte.js';
import { toast } from '../stores/toast.svelte.js';
import { THEME_LIST } from '../themes/index.js';
import { chartHref, targetHref } from '../utils/navigation.js';
import { formatMsNum } from '../utils/ui.js';

export type PaletteSection = 'Targets' | 'Groups' | 'Rankings' | 'Commands';

export interface PaletteItem {
	id: string;
	section: PaletteSection;
	label: string;
	subtitle?: string;
	badge?: string;
	badgeTone?: 'normal' | 'warn' | 'danger';
	hasLoss?: boolean;
	targetId?: string;
	groupId?: string;
	chartId?: string;
	href?: string;
	keywords: string;
	description?: string;
	action?: () => void;
}

function targetSummaryBadge(targetId: string): {
	badge?: string;
	badgeTone?: 'normal' | 'warn' | 'danger';
	hasLoss: boolean;
} {
	const target = smokepingStore.targetById.get(targetId);
	if (!target || target.sources.length === 0) return { hasLoss: false };

	const medians: number[] = [];
	let maxLoss = 0;
	for (const srcId of target.sources) {
		const sample = smokepingStore.sampleMap.get(`${targetId}::${srcId}`);
		if (!sample || !sample.available || sample.stale) continue;
		if (sample.medianMs !== null) medians.push(sample.medianMs);
		if (sample.lossPercent !== null && sample.lossPercent > maxLoss) {
			maxLoss = sample.lossPercent;
		}
	}

	if (maxLoss >= 50) {
		return {
			badge: t('common.lossPercent', { pct: Math.round(maxLoss) }),
			badgeTone: 'danger',
			hasLoss: true
		};
	}
	if (medians.length > 0) {
		medians.sort((a, b) => a - b);
		const med = medians[Math.floor(medians.length / 2)];
		return {
			badge: `${formatMsNum(med)} ms`,
			badgeTone: maxLoss > 0 ? 'warn' : 'normal',
			hasLoss: maxLoss > 0
		};
	}
	return { hasLoss: maxLoss > 0 };
}

export function buildPaletteItems(locale: Locale): PaletteItem[] {
	const items: PaletteItem[] = [];
	const manifest = smokepingStore.manifest;

	for (const group of smokepingStore.sidebarGroups) {
		if (group.navId === 'chart') continue;
		const localizedGroup = resolveGroupLabel(group.id, group.label, locale);
		for (const item of group.items) {
			if (!item.targetId) continue;
			const { badge, badgeTone, hasLoss } = targetSummaryBadge(item.targetId);
			const localizedLabel = resolveTargetLabel(item.targetId, item.label, locale);
			items.push({
				id: item.id,
				section: 'Targets',
				label: localizedLabel,
				subtitle: localizedGroup,
				badge,
				badgeTone,
				hasLoss,
				targetId: item.targetId,
				href: targetHref(item.targetId),
				keywords:
					`${item.label} ${localizedLabel} ${item.title} ${group.label} ${localizedGroup} ${item.targetId} ${item.probe ?? ''}`.toLowerCase()
			});
		}
	}

	if (manifest) {
		for (const target of manifest.targets) {
			if (target.id === '' || target.sources.length > 0) continue;
			const parentTarget = target.parent ? smokepingStore.targetById.get(target.parent) : null;
			const localizedLabel = resolveGroupLabel(target.id, target.menu, locale);
			const localizedParent = parentTarget
				? resolveGroupLabel(parentTarget.id, parentTarget.menu, locale)
				: undefined;
			items.push({
				id: `group:${target.id}`,
				section: 'Groups',
				label: localizedLabel,
				subtitle: localizedParent,
				groupId: target.id,
				href: targetHref(target.id),
				keywords:
					`${target.menu} ${localizedLabel} ${target.title} ${target.id} group`.toLowerCase()
			});
		}

		for (const chart of manifest.presentation.charts) {
			const rawLabel = chart.title ?? chart.menu ?? chart.id;
			const label = resolveChartLabel(chart.id, rawLabel, locale);
			items.push({
				id: `chart:${chart.id}`,
				section: 'Rankings',
				label,
				subtitle: `Top ${chart.limit} / ${chart.unit}`,
				chartId: chart.id,
				href: chartHref(chart.id),
				keywords:
					`${label} ${rawLabel} ${chart.menu ?? ''} ${chart.id} chart ranking 排行 榜单`.toLowerCase()
			});
		}
	}

	items.push(
		{
			id: 'cmd:home',
			section: 'Commands',
			label: t('cmd.goHome'),
			description: t('cmd.goHomeDesc'),
			href: '/',
			keywords: 'home overview dashboard 首页 总览'
		},
		{
			id: 'cmd:refresh',
			section: 'Commands',
			label: t('cmd.refresh'),
			description: t('cmd.refreshDesc'),
			keywords: 'refresh reload update sync 刷新 更新',
			action: () => smokepingStore.refreshAll(true)
		},
		{
			id: 'cmd:width',
			section: 'Commands',
			label: preferences.fullWidth ? t('cmd.disableFullWidth') : t('cmd.enableFullWidth'),
			description: t('cmd.fullWidthDesc'),
			keywords: 'full width layout wide narrow 全宽 宽度',
			action: () => {
				preferences.toggleFullWidth();
				toast.info(preferences.fullWidth ? t('toast.fullWidthEnabled') : t('toast.standardWidth'));
			}
		},
		{
			id: 'cmd:theme-dark',
			section: 'Commands',
			label: t('cmd.themeDark'),
			description: t('cmd.themeDarkDesc'),
			keywords: 'theme dark mode appearance 主题 深色 暗色',
			action: () => {
				theme.set('dark');
				toast.info(t('toast.themeDark'));
			}
		},
		{
			id: 'cmd:theme-light',
			section: 'Commands',
			label: t('cmd.themeLight'),
			description: t('cmd.themeLightDesc'),
			keywords: 'theme light mode appearance 主题 浅色 亮色',
			action: () => {
				theme.set('light');
				toast.info(t('toast.themeLight'));
			}
		},
		{
			id: 'cmd:theme-system',
			section: 'Commands',
			label: t('cmd.themeAuto'),
			description: t('cmd.themeAutoDesc'),
			keywords: 'theme auto system appearance 主题 自动 系统',
			action: () => {
				theme.set('system');
				toast.info(t('toast.themeSystem'));
			}
		},
		{
			id: 'cmd:font-mono',
			section: 'Commands',
			label: t('cmd.fontMono'),
			description: t('cmd.fontMonoDesc'),
			keywords: 'font mono monospace ibm plex 字体 等宽',
			action: () => {
				preferences.setFont('mono');
				toast.info(t('toast.fontMono'));
			}
		},
		{
			id: 'cmd:font-sans',
			section: 'Commands',
			label: t('cmd.fontSans'),
			description: t('cmd.fontSansDesc'),
			keywords: 'font sans ibm plex 字体 无衬线',
			action: () => {
				preferences.setFont('sans');
				toast.info(t('toast.fontSans'));
			}
		},
		{
			id: 'cmd:font-serif',
			section: 'Commands',
			label: t('cmd.fontSerif'),
			description: t('cmd.fontSerifDesc'),
			keywords: 'font serif ibm plex 字体 衬线',
			action: () => {
				preferences.setFont('serif');
				toast.info(t('toast.fontSerif'));
			}
		},
		{
			id: 'cmd:lang-en',
			section: 'Commands',
			label: t('cmd.langEn'),
			description: t('cmd.langEnDesc'),
			keywords: 'language english en i18n 语言 英文 英语',
			action: () => {
				i18n.set('en');
				toast.info(t('toast.languageChanged', { label: 'English' }));
			}
		},
		{
			id: 'cmd:lang-zh-tw',
			section: 'Commands',
			label: t('cmd.langZhTw'),
			description: t('cmd.langZhTwDesc'),
			keywords: 'language chinese zh tw hk hant i18n 语言 語言 中文 繁体 繁體 正体 正體',
			action: () => {
				i18n.set('zh-TW');
				toast.info(t('toast.languageChanged', { label: '正體中文' }));
			}
		},
		{
			id: 'cmd:lang-zh',
			section: 'Commands',
			label: t('cmd.langZh'),
			description: t('cmd.langZhDesc'),
			keywords: 'language chinese zh cn i18n 语言 中文 简体',
			action: () => {
				i18n.set('zh-CN');
				toast.info(t('toast.languageChanged', { label: '简体中文' }));
			}
		},
		...THEME_LIST.map((themeItem) => ({
			id: `cmd:ui-${themeItem.id}`,
			section: 'Commands' as const,
			label: t(themeItem.cmdLabelKey),
			description: t(themeItem.cmdDescKey),
			keywords: themeItem.cmdKeywords,
			action: () => {
				preferences.setUiTheme(themeItem.id);
				toast.info(t(themeItem.toastKey));
			}
		}))
	);

	return items;
}

export function filterPaletteItems(
	allItems: PaletteItem[],
	query: string,
	scopeFilter: 'all' | PaletteSection,
	lossOnly: boolean
): PaletteItem[] {
	let pool = allItems;
	if (scopeFilter !== 'all') {
		pool = pool.filter((i) => i.section === scopeFilter);
	}
	if (lossOnly) {
		pool = pool.filter((i) => i.hasLoss);
	}

	const q = query.trim().toLowerCase();
	if (!q) {
		if (scopeFilter !== 'all' || lossOnly) return pool.slice(0, 40);
		return [
			...pool.filter((i) => i.section === 'Targets').slice(0, 8),
			...pool.filter((i) => i.section === 'Groups').slice(0, 4),
			...pool.filter((i) => i.section === 'Rankings').slice(0, 4),
			...pool.filter((i) => i.section === 'Commands').slice(0, 4)
		];
	}

	const terms = q.split(/\s+/).filter(Boolean);
	return pool
		.filter((item) => terms.every((term) => item.keywords.includes(term)))
		.sort((a, b) => {
			const aPrefix = a.label.toLowerCase().startsWith(q) ? 0 : 1;
			const bPrefix = b.label.toLowerCase().startsWith(q) ? 0 : 1;
			return aPrefix - bPrefix;
		})
		.slice(0, 40);
}

export function groupPaletteResults(filteredItems: PaletteItem[]): Array<{
	section: PaletteSection;
	items: Array<PaletteItem & { flatIndex: number }>;
}> {
	const order: PaletteSection[] = ['Targets', 'Groups', 'Rankings', 'Commands'];
	const result: Array<{
		section: PaletteSection;
		items: Array<PaletteItem & { flatIndex: number }>;
	}> = [];
	let idx = 0;
	for (const section of order) {
		const bucket = filteredItems
			.filter((i) => i.section === section)
			.map((item) => ({ ...item, flatIndex: idx++ }));
		if (bucket.length > 0) {
			result.push({ section, items: bucket });
		}
	}
	return result;
}
