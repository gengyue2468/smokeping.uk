import {
	chartHref,
	compareChartIds,
	resolveChartLabel,
	resolveGroupLabel,
	resolveNavDisplay,
	resolveTargetLabel,
	stripLabelPrefix,
	t,
	targetHref,
	targetIdFromPathParam,
	type Locale,
	type NavItem,
	type SidebarGroup,
	type SmokepingManifest,
	type SmokepingTarget
} from '#lib';

export interface TreeSection {
	id: string;
	label: string;
	href: string;
	isChart: boolean;
	subgroups: SidebarGroup[];
	flat: boolean;
	containsActive: boolean;
}

export function buildLegacyTreeSections(
	groups: SidebarGroup[],
	navItems: NavItem[],
	manifest: SmokepingManifest | null,
	filter: string,
	pathname: string,
	locale: Locale
): TreeSection[] {
	const filteredNavs = navItems.filter((n) => n.id !== 'home');
	const byNav = new Map<string, SidebarGroup[]>();

	for (const g of groups) {
		const bucket = byNav.get(g.navId) ?? [];
		bucket.push(g);
		byNav.set(g.navId, bucket);
	}

	const term = filter.trim().toLowerCase();
	const sections: TreeSection[] = [];
	const firstChartId = [...(manifest?.presentation.charts ?? [])].sort((a, b) =>
		compareChartIds(a.id, b.id)
	)[0]?.id;

	for (const nav of filteredNavs) {
		const rawSubs = byNav.get(nav.id) ?? [];
		if (rawSubs.length === 0) continue;

		const display = resolveNavDisplay(nav, locale);
		const isChart = nav.id === 'chart';

		const filteredSubs: SidebarGroup[] = [];
		for (const sub of rawSubs) {
			const subLabel = resolveGroupLabel(sub.id, sub.label, locale);
			const items = term
				? sub.items.filter((item) => {
						const itemLabel =
							item.kind === 'chart' && item.chartId
								? resolveChartLabel(item.chartId, item.label, locale)
								: item.targetId
									? resolveTargetLabel(item.targetId, item.label, locale)
									: item.label;
						const hay =
							`${item.label} ${itemLabel} ${sub.label} ${subLabel} ${item.targetId ?? item.chartId ?? ''}`.toLowerCase();
						return hay.includes(term);
					})
				: sub.items;

			if (items.length > 0) {
				filteredSubs.push({ ...sub, items });
			}
		}

		if (filteredSubs.length === 0) continue;

		const sectionHref = isChart ? chartHref(firstChartId ?? 'loss') : targetHref(nav.id);
		const containsActive = isChart
			? pathname.startsWith('/charts/')
			: pathname === sectionHref || pathname.startsWith(`${sectionHref}/`);

		const flat = filteredSubs.length === 1 && filteredSubs[0].id === nav.id;
		sections.push({
			id: nav.id,
			label: display.label,
			href: sectionHref,
			isChart,
			subgroups: filteredSubs,
			flat,
			containsActive
		});
	}

	return sections;
}

export function buildLegacyPathCrumbs(
	pathname: string,
	manifest: SmokepingManifest | null,
	targetById: Map<string, SmokepingTarget>,
	locale: Locale
): Array<{ label: string; href?: string }> {
	const crumbs: Array<{ label: string; href?: string }> = [];
	if (pathname.startsWith('/targets/')) {
		const fullId = targetIdFromPathParam(pathname.slice('/targets/'.length));
		if (!fullId) return crumbs;
		const segments = fullId.split('.');
		for (let i = 0; i < segments.length; i++) {
			const id = segments.slice(0, i + 1).join('.');
			const node = targetById.get(id);
			const isContainer = !node || node.sources.length === 0;
			const raw = node?.menu ?? segments[i];
			const label = stripLabelPrefix(
				isContainer ? resolveGroupLabel(id, raw, locale) : resolveTargetLabel(id, raw, locale)
			);
			crumbs.push({
				label,
				href: i === segments.length - 1 ? undefined : targetHref(id)
			});
		}
	} else if (pathname.startsWith('/charts/')) {
		const chartId = decodeURIComponent(pathname.slice('/charts/'.length).split('/')[0] ?? '');
		const def = manifest?.presentation.charts.find((c) => c.id === chartId);
		crumbs.push({ label: t('sidebar.navChart'), href: chartHref(chartId || 'loss') });
		crumbs.push({
			label: resolveChartLabel(chartId, def?.title ?? def?.menu ?? chartId, locale)
		});
	}
	return crumbs;
}
