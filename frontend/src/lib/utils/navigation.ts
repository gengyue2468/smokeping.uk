import { compareChartIds, resolveNavIcon, type NavIconKind } from '../config/index.js';
import type { SmokepingManifest, SmokepingTarget } from '../api/smokeping.js';

export type NavId = string;

export interface SidebarItem {
	id: string;
	label: string;
	kind: 'chart' | 'target' | 'category' | 'all';
	targetId?: string;
	chartId?: string;
	probe?: string | null;
	href?: string;
	children?: SidebarItem[];
}

export interface NavItem {
	id: NavId;
	label: string;
	icon: NavIconKind;
	href: string;
	builtin?: boolean;
	children: SidebarItem[];
}

export interface SidebarGroup {
	id: string;
	navId: NavId;
	label: string;
	items: SidebarItem[];
}

function toTargetItem(target: SmokepingTarget): SidebarItem {
	return {
		id: `target:${target.id}`,
		label: target.menu,
		kind: 'target',
		targetId: target.id,
		probe: target.probe
	};
}

function toAllItem(categoryId: string): SidebarItem {
	return {
		id: `all:${categoryId}`,
		label: 'All',
		kind: 'all',
		targetId: categoryId,
		href: targetHref(categoryId)
	};
}

function indexByParent(targets: SmokepingTarget[]): Map<string, SmokepingTarget[]> {
	const byParent = new Map<string, SmokepingTarget[]>();
	for (const target of targets) {
		if (target.parent === null) continue;
		const list = byParent.get(target.parent) ?? [];
		list.push(target);
		byParent.set(target.parent, list);
	}
	return byParent;
}

function buildTargetItem(
	node: SmokepingTarget,
	byParent: Map<string, SmokepingTarget[]>
): SidebarItem | null {
	const children = byParent.get(node.id) ?? [];
	const childItems = children
		.map((child) => buildTargetItem(child, byParent))
		.filter((item): item is SidebarItem => item !== null);

	if (node.sources.length > 0 && childItems.length === 0) {
		return toTargetItem(node);
	}
	if (childItems.length === 0 && node.sources.length === 0) {
		return null;
	}

	const items: SidebarItem[] = [toAllItem(node.id)];
	if (node.sources.length > 0) items.push(toTargetItem(node));
	items.push(...childItems);

	return {
		id: `category:${node.id}`,
		label: node.menu || node.title || node.id,
		kind: 'category',
		targetId: node.id,
		children: items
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
	if (query?.source && query.source !== '__all__') params.set('source', query.source);
	if (query?.range) params.set('range', query.range);
	const qs = params.toString();
	return `/targets/${path}${qs ? `?${qs}` : ''}`;
}

export function chartHref(chartId: string, query?: { source?: string | null }): string {
	const params = new URLSearchParams();
	if (query?.source && query.source !== '__all__') params.set('source', query.source);
	const qs = params.toString();
	return `/charts/${encodeURIComponent(chartId)}${qs ? `?${qs}` : ''}`;
}

export function groupHref(groupId: string, query?: { source?: string | null }): string {
	return targetHref(groupId, query);
}

export function itemHref(item: SidebarItem): string {
	if (item.kind === 'all') {
		return item.href ?? (item.targetId ? targetHref(item.targetId) : '/');
	}
	if (item.kind === 'chart' && item.chartId) {
		return chartHref(item.chartId);
	}
	if (item.kind === 'target' && item.targetId) {
		return targetHref(item.targetId);
	}
	if (item.kind === 'category' && item.targetId) {
		return targetHref(item.targetId);
	}
	return item.href ?? '/';
}

export function targetIdFromPathParam(param: string): string {
	return param
		.split('/')
		.filter(Boolean)
		.map((segment) => decodeURIComponent(segment))
		.join('.');
}

export function resolveNavIdFromPathname(
	pathname: string,
	navItems: NavItem[],
	targetById: Map<string, SmokepingTarget>
): NavId | null {
	if (pathname === '/') return 'home';
	if (pathname === '/charts' || pathname.startsWith('/charts/')) {
		return navItems.some((item) => item.id === 'chart') ? 'chart' : null;
	}
	if (pathname.startsWith('/targets/')) {
		const fullId = targetIdFromPathParam(pathname.slice('/targets/'.length));
		if (!fullId) return null;

		let topId = '';
		let currentId = fullId;
		const visited = new Set<string>();
		while (currentId && !visited.has(currentId)) {
			visited.add(currentId);
			const node = targetById.get(currentId);
			if (!node) break;
			if (node.parent === '') {
				topId = currentId;
				break;
			}
			if (!node.parent) break;
			currentId = node.parent;
		}
		if (!topId) topId = fullId.split('.')[0] ?? '';
		if (topId && navItems.some((item) => item.id === topId)) return topId;
	}
	return null;
}

function collectContainerGroups(
	node: SmokepingTarget,
	navId: NavId,
	byParent: Map<string, SmokepingTarget[]>,
	groups: SidebarGroup[]
) {
	const children = byParent.get(node.id) ?? [];
	const label = node.menu || node.title || node.id;

	if (children.length === 0) {
		if (node.sources.length > 0) {
			groups.push({
				id: node.id,
				navId,
				label,
				items: [toTargetItem(node)]
			});
		}
		return;
	}

	const directLeaves = children.filter(
		(child) => child.sources.length > 0 && (byParent.get(child.id)?.length ?? 0) === 0
	);
	const items = [
		...(node.sources.length > 0 ? [toTargetItem(node)] : []),
		...directLeaves.map((child) => toTargetItem(child))
	];

	if (items.length > 0) {
		groups.push({ id: node.id, navId, label, items });
	}

	for (const child of children) {
		const hasChildren = (byParent.get(child.id)?.length ?? 0) > 0;
		if (hasChildren || child.sources.length === 0) {
			collectContainerGroups(child, navId, byParent, groups);
		}
	}
}

export function buildSidebarGroups(manifest: SmokepingManifest): SidebarGroup[] {
	const groups: SidebarGroup[] = [];

	if (manifest.presentation.charts.length > 0) {
		const charts = [...manifest.presentation.charts].sort((a, b) => compareChartIds(a.id, b.id));
		groups.push({
			id: 'chart',
			navId: 'chart',
			label: 'Chart',
			items: charts.map((chart) => ({
				id: `chart:${chart.id}`,
				label: chart.title ?? chart.menu ?? chart.id,
				kind: 'chart',
				chartId: chart.id
			}))
		});
	}

	const byParent = indexByParent(manifest.targets);
	const topSections = byParent.get('') ?? [];
	for (const section of topSections) {
		collectContainerGroups(section, section.id, byParent, groups);
	}

	return groups;
}

export function buildNavItems(manifest: SmokepingManifest | null): NavItem[] {
	const items: NavItem[] = [
		{ id: 'home', label: 'Home', icon: 'home', href: '/', builtin: true, children: [] }
	];
	if (!manifest) return items;

	const groups = buildSidebarGroups(manifest);

	const chartGroup = groups.find((group) => group.navId === 'chart');
	if (chartGroup && chartGroup.items.length > 0) {
		items.push({
			id: 'chart',
			label: 'Chart',
			icon: 'chart',
			href: '/charts',
			builtin: true,
			children: chartGroup.items
		});
	}

	const byParent = indexByParent(manifest.targets);
	const topSections = byParent.get('') ?? [];
	for (const section of topSections) {
		const built = buildTargetItem(section, byParent);
		if (!built) continue;

		const children = built.kind === 'category' ? (built.children ?? []) : [];
		const label = section.menu || section.title || section.id;
		items.push({
			id: section.id,
			label,
			href: targetHref(section.id),
			icon: resolveNavIcon({ id: section.id, label, title: section.title }),
			children
		});
	}

	return items;
}
