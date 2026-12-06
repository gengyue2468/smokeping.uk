<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import {
		LOCALES,
		appState,
		appStore,
		chartHref,
		compareChartIds,
		formatHktDateTime,
		i18n,
		pickLocalized,
		preferences,
		resolveChartLabel,
		resolveGroupLabel,
		resolveNavDisplay,
		resolveTargetLabel,
		siteConfig,
		smokepingStore,
		stripLabelPrefix,
		t,
		targetHref,
		targetIdFromPathParam,
		type SidebarGroup
	} from '#lib';

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();

	let filter = $state('');
	let sidebarHidden = $state(false);
	let mobileMenuOpen = $state(false);

	const collapsedGroups = $derived(appState.state.collapsedGroups);
	const pathname = $derived(page.url.pathname);
	const syncWarning = $derived(
		smokepingStore.syncError || smokepingStore.syncStale || smokepingStore.syncFuture
	);

	$effect(() => {
		void page.url.pathname;
		mobileMenuOpen = false;
	});

	interface TreeSection {
		id: string;
		label: string;
		href: string;
		isChart: boolean;
		subgroups: SidebarGroup[];
		flat: boolean;
		containsActive: boolean;
	}

	const treeSections = $derived.by<TreeSection[]>(() => {
		const groups = smokepingStore.sidebarGroups;
		const navItems = smokepingStore.navItems.filter((n) => n.id !== 'home');
		const byNav = new Map<string, SidebarGroup[]>();

		for (const g of groups) {
			const bucket = byNav.get(g.navId) ?? [];
			bucket.push(g);
			byNav.set(g.navId, bucket);
		}

		const term = filter.trim().toLowerCase();
		const sections: TreeSection[] = [];

		for (const nav of navItems) {
			const rawSubs = byNav.get(nav.id) ?? [];
			if (rawSubs.length === 0) continue;

			const display = resolveNavDisplay(nav, i18n.locale);
			const isChart = nav.id === 'chart';
			const firstChartId = [...(smokepingStore.manifest?.presentation.charts ?? [])].sort((a, b) =>
				compareChartIds(a.id, b.id)
			)[0]?.id;

			const filteredSubs: SidebarGroup[] = [];
			for (const sub of rawSubs) {
				const subLabel = resolveGroupLabel(sub.id, sub.label, i18n.locale);
				const items = term
					? sub.items.filter((item) => {
							const itemLabel =
								item.kind === 'chart' && item.chartId
									? resolveChartLabel(item.chartId, item.label, i18n.locale)
									: item.targetId
										? resolveTargetLabel(item.targetId, item.label, i18n.locale)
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
	});

	const pathCrumbs = $derived.by<Array<{ label: string; href?: string }>>(() => {
		const crumbs: Array<{ label: string; href?: string }> = [];
		if (pathname.startsWith('/targets/')) {
			const fullId = targetIdFromPathParam(pathname.slice('/targets/'.length));
			if (!fullId) return crumbs;
			const segments = fullId.split('.');
			for (let i = 0; i < segments.length; i++) {
				const id = segments.slice(0, i + 1).join('.');
				const node = smokepingStore.targetById.get(id);
				const isContainer = !node || node.sources.length === 0;
				const raw = node?.menu ?? segments[i];
				const label = stripLabelPrefix(
					isContainer
						? resolveGroupLabel(id, raw, i18n.locale)
						: resolveTargetLabel(id, raw, i18n.locale)
				);
				crumbs.push({
					label,
					href: i === segments.length - 1 ? undefined : targetHref(id)
				});
			}
		} else if (pathname.startsWith('/charts/')) {
			const chartId = decodeURIComponent(pathname.slice('/charts/'.length).split('/')[0] ?? '');
			const def = smokepingStore.manifest?.presentation.charts.find((c) => c.id === chartId);
			crumbs.push({ label: t('sidebar.navChart'), href: chartHref(chartId || 'loss') });
			crumbs.push({
				label: resolveChartLabel(chartId, def?.title ?? def?.menu ?? chartId, i18n.locale)
			});
		}
		return crumbs;
	});

	function toggleCollapse(key: string) {
		appStore.getState().toggleGroupCollapsed(key);
	}
</script>

{#snippet sidebarContent()}
	<!-- Classic SmokePing header with SmokePing.UK logo -->
	<div class="legacy-sidebar-header flex shrink-0 items-center px-3">
		<a href="/" class="inline-flex items-baseline no-underline">
			<span class="legacy-logo-smoke">smoke</span><span class="legacy-logo-ping">ping</span><span
				class="legacy-logo-uk"
			>
				.UK
			</span>
		</a>
	</div>

	<div class="sidebar-scroll flex-1 overflow-x-hidden overflow-y-auto pt-2.5 pb-4">
		<!-- Classic #232323 filter box -->
		<div class="mx-2.5 mb-2.5">
			<input
				bind:value={filter}
				type="text"
				placeholder={t('common.filterPlaceholder')}
				aria-label={t('common.filterPlaceholder')}
				class="legacy-sidebar-input"
			/>
		</div>

		<!-- Classic ul.menu tree -->
		<ul class="legacy-menu">
			<li class="legacy-menu-item {pathname === '/' ? 'is-active' : ''}">
				<a href="/" class="legacy-menu-link font-bold {pathname === '/' ? 'is-active' : ''}">
					{t('sidebar.navHome').toUpperCase()}
				</a>
			</li>

			{#if smokepingStore.loadingManifest && treeSections.length === 0}
				<li class="px-3 py-2 text-xs text-[#999999]">Loading...</li>
			{:else if smokepingStore.manifestError && treeSections.length === 0}
				<li class="px-3 py-2 text-xs text-[#ff8a8a]">
					<p>{smokepingStore.manifestError}</p>
					<button
						type="button"
						onclick={() => smokepingStore.loadManifest()}
						class="mt-1 cursor-pointer text-[#67c2ef] underline"
					>
						{t('common.retry')}
					</button>
				</li>
			{:else}
				{#each treeSections as section (section.id)}
					{@const secKey = `legacy:sec:${section.id}`}
					{@const secCollapsed = !!collapsedGroups[secKey] && !filter.trim()}
					{@const secActive = pathname === section.href}
					<li
						class="legacy-menu-item {secActive
							? 'is-active'
							: section.containsActive || !secCollapsed
								? 'is-open'
								: ''}"
					>
						<div class="flex items-center">
							<a
								href={section.href}
								class="legacy-menu-link min-w-0 flex-1 truncate {secActive || section.containsActive
									? 'is-active'
									: ''}"
							>
								{section.label}
							</a>
							<button
								type="button"
								onclick={() => toggleCollapse(secKey)}
								aria-expanded={!secCollapsed}
								aria-label="Toggle {section.label}"
								class="shrink-0 cursor-pointer px-2 font-mono text-[11px] text-[#999999] hover:text-white"
							>
								{secCollapsed ? '+' : '−'}
							</button>
						</div>

						{#if !secCollapsed}
							{#if section.flat}
								<ul class="legacy-submenu">
									{#each section.subgroups[0].items as item (item.id)}
										{@const href =
											item.kind === 'chart' && item.chartId
												? chartHref(item.chartId)
												: item.targetId
													? targetHref(item.targetId)
													: '/'}
										{@const active = pathname === href}
										{@const label =
											item.kind === 'chart' && item.chartId
												? resolveChartLabel(item.chartId, item.label, i18n.locale)
												: item.targetId
													? stripLabelPrefix(
															resolveTargetLabel(item.targetId, item.label, i18n.locale)
														)
													: stripLabelPrefix(item.label)}
										<li>
											<a
												{href}
												class="legacy-menu-link truncate {active ? 'is-active font-semibold' : ''}"
											>
												{label}
											</a>
										</li>
									{/each}
								</ul>
							{:else}
								<ul class="legacy-submenu space-y-0.5">
									{#each section.subgroups as sub (sub.id)}
										{@const subKey = `legacy:sub:${sub.id}`}
										{@const subCollapsed = !!collapsedGroups[subKey] && !filter.trim()}
										{@const subHref = targetHref(sub.id)}
										{@const subActive = pathname === subHref}
										{@const subContains = pathname.startsWith(`${subHref}/`)}
										{@const subLabel = stripLabelPrefix(
											resolveGroupLabel(sub.id, sub.label, i18n.locale)
										)}
										<li>
											<div class="flex items-center">
												<a
													href={subHref}
													class="legacy-menu-link min-w-0 flex-1 truncate {subActive || subContains
														? 'is-active'
														: ''}"
												>
													{subLabel}
												</a>
												<button
													type="button"
													onclick={() => toggleCollapse(subKey)}
													aria-expanded={!subCollapsed}
													aria-label="Toggle {subLabel}"
													class="shrink-0 cursor-pointer px-1.5 font-mono text-[10px] text-[#999999] hover:text-white"
												>
													{subCollapsed ? '+' : '−'}
												</button>
											</div>

											{#if !subCollapsed}
												<ul class="ml-2 border-l border-[#4a4a4a] pl-1.5">
													{#each sub.items as item (item.id)}
														{@const href = item.targetId ? targetHref(item.targetId) : '/'}
														{@const active = pathname === href}
														{@const label = item.targetId
															? stripLabelPrefix(
																	resolveTargetLabel(item.targetId, item.label, i18n.locale)
																)
															: stripLabelPrefix(item.label)}
														<li>
															<a
																{href}
																class="legacy-menu-link truncate {active
																	? 'is-active font-semibold'
																	: ''}"
															>
																{label}
															</a>
														</li>
													{/each}
												</ul>
											{/if}
										</li>
									{/each}
								</ul>
							{/if}
						{/if}
					</li>
				{/each}
			{/if}
		</ul>
	</div>
{/snippet}

<div class="legacy-shell min-h-svh w-full overflow-x-hidden">
	<!-- Unified SmokePing 250px #4c4c4c sidebar (slides in on mobile & desktop identically to official SmokePing) -->
	<aside
		class="legacy-sidebar fixed top-0 bottom-0 z-40 flex w-[250px] flex-col transition-[left] duration-300 ease-out {mobileMenuOpen
			? 'left-0'
			: '-left-[250px]'} {sidebarHidden ? 'md:-left-[250px]' : 'md:left-0'}"
	>
		{@render sidebarContent()}
	</aside>

	<!-- Transparent tap-to-close area over exposed content on mobile (no dark modal backdrop) -->
	{#if mobileMenuOpen}
		<button
			type="button"
			aria-label={t('layout.closeSidebar')}
			onclick={() => (mobileMenuOpen = false)}
			class="fixed top-[50px] right-0 bottom-0 left-[250px] z-30 bg-transparent md:hidden"
		></button>
	{/if}

	<!-- Official SmokePing 50px glossy gradient navbar (slides right with sidebar on mobile!) -->
	<header
		class="legacy-navbar fixed top-0 right-0 z-30 flex items-center justify-between transition-[left] duration-300 ease-out {mobileMenuOpen
			? 'left-[250px]'
			: 'left-0'} {sidebarHidden ? 'md:left-0' : 'md:left-[250px]'}"
	>
		<div class="flex h-full min-w-0 items-center">
			<!-- Iconic SmokePing 50x50 chunky 3-bar menu button -->
			<button
				type="button"
				onclick={() => {
					if (window.matchMedia('(max-width: 767px)').matches) {
						mobileMenuOpen = !mobileMenuOpen;
					} else {
						sidebarHidden = !sidebarHidden;
					}
				}}
				aria-label={t('legacy.menu')}
				class="flex h-[50px] w-[50px] shrink-0 cursor-pointer items-center justify-center border-r border-[var(--legacy-navbar-border)] text-black opacity-30 transition-opacity hover:opacity-50"
			>
				<svg viewBox="0 0 28 24" fill="currentColor" class="h-6 w-7" aria-hidden="true">
					<rect x="0" y="1" width="28" height="4" />
					<rect x="0" y="10" width="28" height="4" />
					<rect x="0" y="19" width="28" height="4" />
				</svg>
			</button>

			<!-- Breadcrumb path -->
			<div class="flex min-w-0 items-center gap-1.5 overflow-hidden px-3 text-xs">
				<a href="/" class="legacy-link shrink-0 font-semibold">{siteConfig.title}</a>
				{#each pathCrumbs as crumb, idx (`${crumb.label}-${idx}`)}
					<span class="shrink-0 text-[var(--legacy-muted)]">/</span>
					{#if crumb.href}
						<a href={crumb.href} class="legacy-link truncate">{crumb.label}</a>
					{:else}
						<span class="truncate font-semibold text-[var(--legacy-text)]">{crumb.label}</span>
					{/if}
				{/each}
			</div>
		</div>

		<!-- Right navbar controls (classic vertical separators) -->
		<div class="flex h-full shrink-0 items-center text-xs">
			<span
				class="hidden h-full items-center border-l border-[var(--legacy-navbar-border)] px-3 text-[11px] tabular-nums lg:inline-flex {syncWarning
					? 'font-semibold text-[var(--legacy-warn-text)]'
					: 'text-[var(--legacy-muted)]'}"
			>
				{#if smokepingStore.sync}
					{t('layout.syncCompleted')}: {formatHktDateTime(smokepingStore.sync.completedAt, {
						seconds: true
					})}
				{:else if smokepingStore.syncError}
					{t('layout.syncUnavailable')}
				{:else}
					{t('layout.syncLoading')}
				{/if}
			</span>

			<button
				type="button"
				onclick={() => smokepingStore.refreshAll(true)}
				disabled={smokepingStore.refreshing}
				class="hidden h-full cursor-pointer items-center border-l border-[var(--legacy-navbar-border)] px-3 text-xs text-[#333333] hover:bg-black/5 disabled:opacity-50 sm:inline-flex"
			>
				{t('layout.refreshNow')}
			</button>

			<div
				class="hidden h-full items-center gap-1.5 border-l border-[var(--legacy-navbar-border)] px-2.5 text-[11px] sm:inline-flex"
			>
				{#each LOCALES as loc, idx (loc.id)}
					{#if idx > 0}
						<span class="text-[#aaaaaa]">|</span>
					{/if}
					<button
						type="button"
						onclick={() => i18n.set(loc.id)}
						class="cursor-pointer {i18n.locale === loc.id
							? 'font-bold text-[#111111] underline'
							: 'legacy-link'}"
					>
						{loc.id === 'en' ? 'EN' : loc.label}
					</button>
				{/each}
			</div>

			<button
				type="button"
				onclick={() => preferences.setUiTheme('modern')}
				class="inline-flex h-full cursor-pointer items-center border-l border-[var(--legacy-navbar-border)] px-3 text-xs font-medium text-[#333333] hover:bg-black/5 hover:text-[#000000]"
			>
				{t('legacy.switchModern')}
			</button>
		</div>
	</header>

	<!-- Main content area & classic footer -->
	<div
		class="flex min-h-svh flex-col pt-[50px] transition-[padding-left] duration-300 {sidebarHidden
			? 'md:pl-0'
			: 'md:pl-[250px]'}"
	>
		<main class="flex-1 px-3 py-3 md:px-4">
			{@render children()}
		</main>

		<footer
			class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--legacy-panel-border)] px-4 py-2 text-[10px] text-[var(--legacy-muted)]"
		>
			<p class="m-0">
				{#if siteConfig.banner.enabled}
					{pickLocalized(siteConfig.banner.text, i18n.locale, '')}
					{#each siteConfig.banner.links as link (link.id)}
						<span class="mx-1.5">|</span>
						<a
							href={link.href}
							target="_blank"
							rel="noopener noreferrer"
							class="text-[var(--legacy-muted)] hover:underline"
						>
							{pickLocalized(link.label, i18n.locale, link.id)}
						</a>
					{/each}
				{/if}
			</p>
		</footer>
	</div>
</div>
