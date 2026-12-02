import type { SmokepingManifest, SmokepingTarget } from './smokeping.js';

export type NavId = 'home' | 'chart' | 'Servers' | 'PublicDNS' | 'Nameservers';

export interface NavItem {
	id: NavId;
	label: string;
	shortLabel: string;
}

export interface SidebarItem {
	id: string;
	label: string;
	title: string;
	navId: Exclude<NavId, 'home'>;
	kind: 'chart' | 'target';
	targetId?: string;
	chartId?: string;
	host?: string;
	probe?: string | null;
}

export interface SidebarGroup {
	id: string;
	navId: Exclude<NavId, 'home'>;
	label: string;
	items: SidebarItem[];
}

export const NAV_ITEMS: NavItem[] = [
	{ id: 'home', label: 'Home', shortLabel: 'Home' },
	{ id: 'chart', label: 'Chart', shortLabel: 'Chart' },
	{ id: 'Servers', label: 'Servers', shortLabel: 'Servers' },
	{ id: 'PublicDNS', label: 'Public DNS', shortLabel: 'DNS' },
	{ id: 'Nameservers', label: 'Nameservers', shortLabel: 'NS' }
];

export const SAMPLE_SIDEBAR_GROUPS: SidebarGroup[] = [
	{
		id: 'sample-chart',
		navId: 'chart',
		label: 'Chart',
		items: [
			{ id: 'sample-1', label: 'Top Standard Deviation', title: '', navId: 'chart', kind: 'chart' },
			{ id: 'sample-2', label: 'Top Max Roundtrip Time', title: '', navId: 'chart', kind: 'chart' },
			{ id: 'sample-3', label: 'Top Packet Loss', title: '', navId: 'chart', kind: 'chart' },
			{
				id: 'sample-4',
				label: 'Top Median Roundtrip Time',
				title: '',
				navId: 'chart',
				kind: 'chart'
			}
		]
	},
	{
		id: 'sample-servers',
		navId: 'Servers',
		label: 'Asia & Pacific',
		items: [
			{ id: 'sample-5', label: 'ap-east-hkg-hkix', title: '', navId: 'Servers', kind: 'target' },
			{
				id: 'sample-6',
				label: 'ap-northeast-tyo-bgp',
				title: '',
				navId: 'Servers',
				kind: 'target'
			},
			{
				id: 'sample-7',
				label: 'ap-southeast-sin-bgp-0',
				title: '',
				navId: 'Servers',
				kind: 'target'
			},
			{ id: 'sample-8', label: 'cn-east-sha', title: '', navId: 'Servers', kind: 'target' }
		]
	},
	{
		id: 'sample-dns',
		navId: 'PublicDNS',
		label: 'Public DNS',
		items: [
			{
				id: 'sample-9',
				label: 'Cloudflare 1.1.1.1',
				title: '',
				navId: 'PublicDNS',
				kind: 'target'
			},
			{ id: 'sample-10', label: 'Google 8.8.8.8', title: '', navId: 'PublicDNS', kind: 'target' },
			{ id: 'sample-11', label: 'AliDNS 223.5.5.5', title: '', navId: 'PublicDNS', kind: 'target' }
		]
	}
];

function isSectionNavId(id: string): id is Exclude<NavId, 'home' | 'chart'> {
	return id === 'Servers' || id === 'PublicDNS' || id === 'Nameservers';
}

function toTargetItem(
	target: SmokepingTarget,
	navId: Exclude<NavId, 'home' | 'chart'>
): SidebarItem {
	return {
		id: `target:${target.id}`,
		label: target.menu,
		title: target.title,
		navId,
		kind: 'target',
		targetId: target.id,
		host: target.host,
		probe: target.probe
	};
}

export function targetHref(
	targetId: string,
	query?: { source?: string | null; range?: string | null }
): string {
	const path = targetId
		.split('.')
		.filter(Boolean)
		.map((segment) => encodeURIComponent(segment))
		.join('/');
	const params = new URLSearchParams();
	if (query?.source) params.set('source', query.source);
	if (query?.range) params.set('range', query.range);
	const qs = params.toString();
	return `/targets/${path}${qs ? `?${qs}` : ''}`;
}

export function chartHref(chartId: string, query?: { source?: string | null }): string {
	const params = new URLSearchParams();
	if (query?.source) params.set('source', query.source);
	const qs = params.toString();
	return `/charts/${encodeURIComponent(chartId)}${qs ? `?${qs}` : ''}`;
}

export function groupHref(groupId: string, query?: { source?: string | null }): string {
	return targetHref(groupId, query);
}

export function itemHref(item: SidebarItem): string {
	if (item.kind === 'chart' && item.chartId) {
		return chartHref(item.chartId);
	}
	if (item.kind === 'target' && item.targetId) {
		return targetHref(item.targetId);
	}
	return '/';
}

export function targetIdFromPathParam(param: string): string {
	return param
		.split('/')
		.filter(Boolean)
		.map((segment) => decodeURIComponent(segment))
		.join('.');
}

export function activeItemIdFromPathname(pathname: string): string | null {
	if (pathname.startsWith('/targets/')) {
		const id = targetIdFromPathParam(pathname.slice('/targets/'.length));
		return id ? `target:${id}` : null;
	}
	if (pathname.startsWith('/charts/')) {
		const id = decodeURIComponent(pathname.slice('/charts/'.length).split('/')[0] ?? '');
		return id ? `chart:${id}` : null;
	}
	return null;
}

export function buildSidebarGroups(manifest: SmokepingManifest): SidebarGroup[] {
	const groups: SidebarGroup[] = [];

	// 1. Chart rankings group
	if (manifest.presentation.charts.length > 0) {
		groups.push({
			id: 'chart',
			navId: 'chart',
			label: 'Chart',
			items: manifest.presentation.charts.map((chart) => ({
				id: `chart:${chart.id}`,
				label: chart.title ?? chart.menu ?? chart.id,
				title: chart.title ?? chart.menu ?? chart.id,
				navId: 'chart',
				kind: 'chart',
				chartId: chart.id
			}))
		});
	}

	// 2. Target hierarchy grouped by top-level sections & subgroups
	const byParent = new Map<string, SmokepingTarget[]>();
	for (const target of manifest.targets) {
		if (target.parent === null) continue;
		const list = byParent.get(target.parent) ?? [];
		list.push(target);
		byParent.set(target.parent, list);
	}

	const topSections = byParent.get('') ?? [];
	for (const section of topSections) {
		if (!isSectionNavId(section.id)) continue;

		const children = byParent.get(section.id) ?? [];
		const directLeaves = children.filter((c) => c.sources.length > 0);
		const subContainers = children.filter((c) => c.sources.length === 0);

		if (directLeaves.length > 0) {
			groups.push({
				id: section.id,
				navId: section.id,
				label: section.menu,
				items: directLeaves.map((t) =>
					toTargetItem(t, section.id as Exclude<NavId, 'home' | 'chart'>)
				)
			});
		}

		for (const sub of subContainers) {
			const subLeaves = (byParent.get(sub.id) ?? []).filter((c) => c.sources.length > 0);
			if (subLeaves.length > 0) {
				groups.push({
					id: sub.id,
					navId: section.id,
					label: sub.menu,
					items: subLeaves.map((t) =>
						toTargetItem(t, section.id as Exclude<NavId, 'home' | 'chart'>)
					)
				});
			}
		}
	}

	return groups;
}
