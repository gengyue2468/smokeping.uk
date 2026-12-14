import type {
	BreadcrumbCrumb,
	BreadcrumbRoot,
	BreadcrumbRootChild,
	BreadcrumbRootItem,
	BreadcrumbSibling
} from '#lib/components/breadcrumb.js';
import {
	chartHref,
	compareChartIds,
	resolveChartLabel,
	resolveGroupLabel,
	resolveNavDisplay,
	resolveTargetLabel,
	siteConfig,
	t,
	targetHref,
	targetIdFromPathParam,
	type FontStack,
	type Locale,
	type NavId,
	type NavItem,
	type SmokepingManifest,
	type SmokepingTarget
} from '#lib';

export const FONT_OPTIONS: Array<{ id: FontStack; label: string; sampleStyle: string }> = [
	{
		id: 'mono',
		label: 'Mono',
		sampleStyle: "font-family: 'IBM Plex Mono', ui-monospace, monospace;"
	},
	{
		id: 'sans',
		label: 'Sans',
		sampleStyle: "font-family: 'IBM Plex Sans', ui-sans-serif, sans-serif;"
	},
	{
		id: 'serif',
		label: 'Serif',
		sampleStyle: "font-family: 'IBM Plex Serif', ui-serif, Georgia, serif;"
	}
];

export const SKULLET_THEME = {
	light: {
		base: 'rgba(55, 53, 47, 0.08)',
		highlight: 'rgba(55, 53, 47, 0.14)'
	},
	dark: {
		base: 'rgba(255, 255, 255, 0.08)',
		highlight: 'rgba(255, 255, 255, 0.14)'
	},
	animation: 'pulse' as const,
	speed: 'slow' as const,
	radius: '4px'
};

function buildTopLevelSiblings(
	manifest: SmokepingManifest | null,
	activeId: string,
	locale: Locale
): BreadcrumbSibling[] {
	const items: BreadcrumbSibling[] = [];
	if ((manifest?.presentation.charts.length ?? 0) > 0) {
		items.push({
			id: 'chart',
			label: t('sidebar.navChart'),
			href: chartHref(manifest?.presentation.charts[0]?.id ?? 'loss'),
			active: activeId === 'chart'
		});
	}
	if (manifest) {
		for (const node of manifest.targets) {
			if (node.parent === '' && node.id !== '') {
				items.push({
					id: node.id,
					label: resolveGroupLabel(node.id, node.menu, locale),
					href: targetHref(node.id),
					active: activeId === node.id
				});
			}
		}
	}
	return items;
}

export function buildBreadcrumbs(
	pathname: string,
	manifest: SmokepingManifest | null,
	targetById: Map<string, SmokepingTarget>,
	locale: Locale
): BreadcrumbCrumb[] {
	if (pathname.startsWith('/targets/')) {
		const fullId = targetIdFromPathParam(pathname.slice('/targets/'.length));
		if (!fullId) return [];
		const segments = fullId.split('.');
		const crumbs: BreadcrumbCrumb[] = [];
		for (let i = 0; i < segments.length; i++) {
			const id = segments.slice(0, i + 1).join('.');
			const targetNode = targetById.get(id);
			const isLast = i === segments.length - 1;
			const isContainer = !targetNode || targetNode.sources.length === 0;
			const rawLabel = targetNode?.menu ?? segments[i];
			const label = isContainer
				? resolveGroupLabel(id, rawLabel, locale)
				: resolveTargetLabel(id, rawLabel, locale);
			const siblings: BreadcrumbSibling[] =
				i === 0
					? buildTopLevelSiblings(manifest, id, locale)
					: manifest
						? manifest.targets
								.filter((n) => n.parent === (targetNode?.parent ?? segments.slice(0, i).join('.')))
								.map((n) => ({
									id: n.id,
									label:
										n.sources.length === 0
											? resolveGroupLabel(n.id, n.menu, locale)
											: resolveTargetLabel(n.id, n.menu, locale),
									href: targetHref(n.id),
									active: n.id === id
								}))
						: [];

			crumbs.push({
				label,
				href: isLast ? undefined : targetHref(id),
				siblings
			});
		}
		return crumbs;
	}

	if (pathname.startsWith('/charts/')) {
		const chartId = decodeURIComponent(pathname.slice('/charts/'.length).split('/')[0] ?? '');
		const sortedCharts = [...(manifest?.presentation.charts ?? [])].sort((a, b) =>
			compareChartIds(a.id, b.id)
		);
		const def = sortedCharts.find((c) => c.id === chartId);
		const chartSiblings: BreadcrumbSibling[] = sortedCharts.map((c) => ({
			id: c.id,
			label: resolveChartLabel(c.id, c.title ?? c.menu ?? c.id, locale),
			href: chartHref(c.id),
			active: c.id === chartId,
			chartId: c.id
		}));
		return [
			{
				label: t('sidebar.navChart'),
				href: chartHref(chartId || 'loss'),
				siblings: buildTopLevelSiblings(manifest, 'chart', locale)
			},
			{
				label: resolveChartLabel(chartId, def?.title ?? def?.menu ?? chartId, locale),
				chartId,
				siblings: chartSiblings
			}
		];
	}

	return [];
}

function resolveFirstChartId(manifest: SmokepingManifest | null): string {
	const sortedCharts = [...(manifest?.presentation.charts ?? [])].sort((a, b) =>
		compareChartIds(a.id, b.id)
	);
	return sortedCharts[0]?.id ?? 'loss';
}

export function resolveNavHref(nav: NavId, manifest: SmokepingManifest | null): string | null {
	if (nav === 'home') return '/';
	if (!manifest || nav.startsWith('__placeholder_')) return null;
	if (nav === 'chart') {
		return manifest.presentation.charts.length > 0
			? chartHref(resolveFirstChartId(manifest))
			: null;
	}
	return targetHref(nav);
}

export function resolveNavIdFromPathname(
	pathname: string,
	navItems: NavItem[],
	targetById: Map<string, SmokepingTarget>
): NavId {
	if (pathname === '/') return 'home';
	if (pathname === '/charts' || pathname.startsWith('/charts/')) {
		return navItems.some((item) => item.id === 'chart') ? 'chart' : 'home';
	}
	if (pathname.startsWith('/targets/')) {
		const fullId = targetIdFromPathParam(pathname.slice('/targets/'.length));
		if (!fullId) return 'home';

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

		if (!topId) {
			topId = fullId.split('.')[0] ?? '';
		}
		if (topId && navItems.some((item) => item.id === topId)) {
			return topId;
		}
	}
	return 'home';
}

export function buildBreadcrumbRoot(
	pathname: string,
	manifest: SmokepingManifest | null,
	navItems: NavItem[],
	locale: Locale,
	faviconSrc: string,
	onNavigateHome: () => void
): BreadcrumbRoot {
	const items: BreadcrumbRootItem[] = [];

	if (manifest) {
		const sortedCharts = [...manifest.presentation.charts].sort((a, b) =>
			compareChartIds(a.id, b.id)
		);
		const firstChartId = sortedCharts[0]?.id ?? 'loss';

		for (const nav of navItems) {
			const display = resolveNavDisplay(nav, locale);

			if (nav.id === 'home') {
				items.push({
					id: 'home',
					label: display.label,
					href: '/',
					icon: display.icon,
					active: pathname === '/'
				});
				continue;
			}

			if (nav.id === 'chart') {
				const children: BreadcrumbRootChild[] = sortedCharts.map((c) => {
					const href = chartHref(c.id);
					return {
						id: c.id,
						label: resolveChartLabel(c.id, c.title ?? c.menu ?? c.id, locale),
						href,
						active: pathname === href,
						chartId: c.id
					};
				});
				items.push({
					id: 'chart',
					label: display.label,
					href: chartHref(firstChartId),
					icon: display.icon,
					active: pathname.startsWith('/charts/'),
					children
				});
				continue;
			}

			const sectionHref = targetHref(nav.id);
			const children: BreadcrumbRootChild[] = manifest.targets
				.filter((n) => n.parent === nav.id)
				.map((n) => {
					const href = targetHref(n.id);
					return {
						id: n.id,
						label:
							n.sources.length === 0
								? resolveGroupLabel(n.id, n.menu, locale)
								: resolveTargetLabel(n.id, n.menu, locale),
						href,
						active: pathname === href || pathname.startsWith(`${href}/`)
					};
				});

			items.push({
				id: nav.id,
				label: display.label,
				href: sectionHref,
				icon: display.icon,
				active: pathname === sectionHref || pathname.startsWith(`${sectionHref}/`),
				children
			});
		}
	}

	return {
		label: siteConfig.title,
		href: '/',
		faviconSrc,
		onNavigateHome,
		items
	};
}
