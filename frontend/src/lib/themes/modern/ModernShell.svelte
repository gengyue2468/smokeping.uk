<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TransitionConfig } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { DropdownMenu, Tooltip as BitsTooltip } from 'bits-ui';
	import { animate } from 'motion';
	import { SkeletonBox, SkulletProvider } from 'skullet/svelte';
	import {
		Desktop,
		DotsHorizontal,
		DoubleArrowRight,
		ExclamationTriangle,
		GithubLogo,
		Globe,
		HamburgerMenu,
		MagnifyingGlass,
		Moon,
		Reload,
		Sun
	} from 'svelte-radix';
	import faviconLight from '#lib/assets/favicon.ico';
	import faviconDark from '#lib/assets/favicon-dark.ico';
	import BreadcrumbNav, {
		type BreadcrumbCrumb,
		type BreadcrumbRoot,
		type BreadcrumbRootChild,
		type BreadcrumbRootItem,
		type BreadcrumbSibling
	} from '#lib/components/BreadcrumbNav.svelte';
	import CommandPalette from '#lib/components/CommandPalette.svelte';
	import SharePopover from '#lib/components/SharePopover.svelte';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import SidePeek from '#lib/components/SidePeek.svelte';
	import Toaster from '#lib/components/Toaster.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import {
		LOCALES,
		activeItemIdFromPathname,
		appState,
		appStore,
		chartHref,
		compareChartIds,
		formatHktDateTime,
		formatHktTime,
		i18n,
		pickLocalized,
		preferences,
		resolveChartLabel,
		resolveGroupLabel,
		resolveNavDisplay,
		resolveTargetLabel,
		sidePeek,
		siteConfig,
		smokepingStore,
		t,
		targetHref,
		targetIdFromPathParam,
		theme,
		type FontStack,
		type NavId,
		type RefreshInterval,
		type ThemeMode
	} from '#lib';
	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();

	const initialMobile =
		typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;

	let isMobile = $state(initialMobile);
	let mobileDrawerOpen = $state(false);
	let sidebarPeeking = $state(false);
	const sidebarOpen = $derived(isMobile ? mobileDrawerOpen : appState.state.sidebarOpen);
	let commandOpen = $state(false);
	let bannerVisible = $state(true);
	let mainEl = $state<HTMLElement | null>(null);
	let peekCloseTimer: ReturnType<typeof setTimeout> | null = null;
	let lastScrollTop = 0;

	const REFRESH_OPTIONS = $derived<Array<{ id: RefreshInterval; label: string }>>([
		{ id: 'off', label: t('layout.refreshOff') },
		{ id: '30s', label: '30s' },
		{ id: '1m', label: '1m' },
		{ id: '5m', label: '5m' }
	]);

	const FONT_OPTIONS: Array<{ id: FontStack; label: string; sampleStyle: string }> = [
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

	const THEME_OPTIONS = $derived<Array<{ id: ThemeMode; label: string }>>([
		{ id: 'system', label: t('layout.themeAuto') },
		{ id: 'light', label: t('layout.themeLight') },
		{ id: 'dark', label: t('layout.themeDark') }
	]);

	const skulletTheme = {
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

	const activeItemId = $derived(activeItemIdFromPathname(page.url.pathname));

	function buildTopLevelSiblings(activeId: string): BreadcrumbSibling[] {
		const manifest = smokepingStore.manifest;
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
						label: resolveGroupLabel(node.id, node.menu, i18n.locale),
						href: targetHref(node.id),
						active: activeId === node.id
					});
				}
			}
		}
		return items;
	}

	const breadcrumbs = $derived.by<BreadcrumbCrumb[]>(() => {
		const pathname = page.url.pathname;
		const manifest = smokepingStore.manifest;

		if (pathname.startsWith('/targets/')) {
			const fullId = targetIdFromPathParam(pathname.slice('/targets/'.length));
			if (!fullId) return [];
			const segments = fullId.split('.');
			const crumbs: BreadcrumbCrumb[] = [];
			for (let i = 0; i < segments.length; i++) {
				const id = segments.slice(0, i + 1).join('.');
				const targetNode = smokepingStore.targetById.get(id);
				const isLast = i === segments.length - 1;
				const isContainer = !targetNode || targetNode.sources.length === 0;
				const rawLabel = targetNode?.menu ?? segments[i];
				const label = isContainer
					? resolveGroupLabel(id, rawLabel, i18n.locale)
					: resolveTargetLabel(id, rawLabel, i18n.locale);
				const siblings: BreadcrumbSibling[] =
					i === 0
						? buildTopLevelSiblings(id)
						: manifest
							? manifest.targets
									.filter(
										(n) => n.parent === (targetNode?.parent ?? segments.slice(0, i).join('.'))
									)
									.map((n) => ({
										id: n.id,
										label:
											n.sources.length === 0
												? resolveGroupLabel(n.id, n.menu, i18n.locale)
												: resolveTargetLabel(n.id, n.menu, i18n.locale),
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
				label: resolveChartLabel(c.id, c.title ?? c.menu ?? c.id, i18n.locale),
				href: chartHref(c.id),
				active: c.id === chartId,
				chartId: c.id
			}));
			return [
				{
					label: t('sidebar.navChart'),
					href: chartHref(chartId || 'loss'),
					siblings: buildTopLevelSiblings('chart')
				},
				{
					label: resolveChartLabel(chartId, def?.title ?? def?.menu ?? chartId, i18n.locale),
					chartId,
					siblings: chartSiblings
				}
			];
		}

		return [];
	});

	const breadcrumbRoot = $derived.by<BreadcrumbRoot>(() => {
		const pathname = page.url.pathname;
		const manifest = smokepingStore.manifest;
		const items: BreadcrumbRootItem[] = [];

		if (manifest) {
			const sortedCharts = [...manifest.presentation.charts].sort((a, b) =>
				compareChartIds(a.id, b.id)
			);

			for (const nav of smokepingStore.navItems) {
				const display = resolveNavDisplay(nav, i18n.locale);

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
					const firstChartId = sortedCharts[0]?.id ?? 'loss';
					const children: BreadcrumbRootChild[] = sortedCharts.map((c) => {
						const href = chartHref(c.id);
						return {
							id: c.id,
							label: resolveChartLabel(c.id, c.title ?? c.menu ?? c.id, i18n.locale),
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
									? resolveGroupLabel(n.id, n.menu, i18n.locale)
									: resolveTargetLabel(n.id, n.menu, i18n.locale),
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
			faviconSrc: theme.isDark ? faviconDark : faviconLight,
			onNavigateHome: () => smokepingStore.setNav('home'),
			items
		};
	});

	const updatedTimeFull = $derived(formatHktTime(smokepingStore.summary?.generatedAt));
	const syncWarning = $derived(
		smokepingStore.syncError || smokepingStore.syncStale || smokepingStore.syncFuture
	);

	const shareTitle = $derived(
		breadcrumbs.length > 0 ? breadcrumbs[breadcrumbs.length - 1].label : siteConfig.title
	);

	$effect(() => {
		const mq = window.matchMedia('(max-width: 767px)');
		const syncMobile = (matches: boolean) => {
			isMobile = matches;
			if (matches) {
				mobileDrawerOpen = false;
				sidebarPeeking = false;
			}
		};
		syncMobile(mq.matches);
		const onChange = (e: MediaQueryListEvent) => syncMobile(e.matches);
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	});
	$effect(() => () => cancelPeekTimer());
	$effect(() => {
		void page.url.pathname;
		mainEl?.scrollTo({ top: 0 });
		lastScrollTop = 0;
		bannerVisible = true;
		sidePeek.close();
	});

	function handleMainScroll(event: Event) {
		const el = event.currentTarget as HTMLElement;
		const st = Math.max(0, el.scrollTop);
		if (st <= 24) {
			bannerVisible = true;
			lastScrollTop = st;
			return;
		}
		const delta = st - lastScrollTop;
		if (delta > 8) {
			bannerVisible = false;
			lastScrollTop = st;
		} else if (delta < -8) {
			bannerVisible = true;
			lastScrollTop = st;
		}
	}

	function easeOutExpo(t: number): number {
		return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
	}

	function menuTransition(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		return {
			duration: params.duration ?? 140,
			easing: easeOutExpo,
			css: (t) =>
				`opacity: ${t}; transform: translateY(${(1 - t) * -4}px) scale(${0.96 + 0.04 * t});`
		};
	}

	function cancelPeekTimer() {
		if (peekCloseTimer !== null) {
			clearTimeout(peekCloseTimer);
			peekCloseTimer = null;
		}
	}

	function openPeek() {
		if (sidebarOpen || isMobile) return;
		cancelPeekTimer();
		sidebarPeeking = true;
	}

	function scheduleClosePeek() {
		if (sidebarOpen || isMobile) return;
		cancelPeekTimer();
		peekCloseTimer = setTimeout(() => {
			sidebarPeeking = false;
			peekCloseTimer = null;
		}, 160);
	}

	function backdropFade(_node: Element): TransitionConfig {
		return {
			duration: 180,
			easing: easeOutExpo,
			css: (t) => `opacity: ${t};`
		};
	}

	function toggleSidebar() {
		cancelPeekTimer();
		if (isMobile) {
			mobileDrawerOpen = !mobileDrawerOpen;
		} else {
			appStore.getState().toggleSidebarOpen();
		}
		sidebarPeeking = false;
	}

	function handleSelectNav(nav: NavId) {
		smokepingStore.setNav(nav);
		if (nav === 'home' && page.url.pathname !== '/') {
			void goto('/');
		}
	}

	function popIn(node: HTMLElement) {
		const controls = animate(
			node,
			{ opacity: [0, 1], scale: [0.9, 1] },
			{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }
		);
		return {
			destroy() {
				controls.stop();
			}
		};
	}
</script>

<SkulletProvider theme={skulletTheme} mode={theme.resolved} reveal="together">
	<BitsTooltip.Provider delayDuration={300}>
		<div class="flex h-svh overflow-hidden overscroll-none bg-surface text-ink">
			<!-- Left-edge hover hotzone for Notion-style peek when collapsed (desktop only) -->
			{#if !isMobile && !sidebarOpen && !sidebarPeeking}
				<div
					aria-hidden="true"
					onmouseenter={openPeek}
					class="fixed top-9 bottom-0 left-0 z-30 w-3"
				></div>
			{/if}

			<!-- Mobile drawer backdrop -->
			{#if isMobile && sidebarOpen}
				<button
					type="button"
					transition:backdropFade
					onclick={() => (mobileDrawerOpen = false)}
					aria-label={t('layout.closeSidebar')}
					class="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px]"
				></button>
			{/if}

			<Sidebar
				open={sidebarOpen}
				peeking={sidebarPeeking}
				mobile={isMobile}
				navItems={smokepingStore.navItems}
				groups={smokepingStore.sidebarGroups}
				loading={smokepingStore.loadingManifest}
				error={smokepingStore.manifestError}
				activeNav={smokepingStore.activeNav}
				{activeItemId}
				onToggle={toggleSidebar}
				onNavigate={() => {
					if (isMobile) mobileDrawerOpen = false;
				}}
				onOpenSearch={() => {
					if (isMobile) mobileDrawerOpen = false;
					commandOpen = !commandOpen;
				}}
				onPeekEnter={openPeek}
				onPeekLeave={scheduleClosePeek}
				onSelectNav={handleSelectNav}
				onRetry={() => smokepingStore.loadManifest()}
			/>

			<div
				bind:this={mainEl}
				onscroll={handleMainScroll}
				class="sidebar-scroll flex min-w-0 flex-1 flex-col overflow-y-auto"
			>
				<header
					class="sticky top-0 z-30 flex h-9 shrink-0 items-center justify-between gap-2 border-b border-line-subtle bg-surface pr-2.5 {sidebarOpen &&
					!isMobile
						? 'pl-5'
						: 'pl-3'}"
				>
					<div class="flex min-w-0 items-center gap-0.5 text-[13px] sm:gap-1">
						{#if !sidebarOpen || isMobile}
							<Tooltip text={t('layout.openSidebar')} side="bottom">
								{#snippet trigger({ props })}
									<button
										{...props}
										use:popIn
										type="button"
										onclick={toggleSidebar}
										onmouseenter={openPeek}
										onmouseleave={scheduleClosePeek}
										aria-label={t('layout.openSidebar')}
										class="group flex size-6 shrink-0 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
									>
										<HamburgerMenu class="size-4 group-hover:hidden" />
										<DoubleArrowRight class="hidden size-4 group-hover:block" />
									</button>
								{/snippet}
							</Tooltip>
						{/if}

						<BreadcrumbNav root={breadcrumbRoot} crumbs={breadcrumbs} mobile={isMobile} />
					</div>

					<!-- Top-right: mobile quick search + share popover + single Notion-style menu -->
					<div class="flex shrink-0 items-center gap-0.5">
						<button
							type="button"
							onclick={() => (commandOpen = true)}
							aria-label={t('common.search')}
							class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95 md:hidden"
						>
							<MagnifyingGlass class="size-3.5" />
						</button>
						<SharePopover pageTitle={shareTitle} />
						<DropdownMenu.Root>
							<Tooltip text={t('layout.pageOptions')} side="bottom">
								{#snippet trigger({ props: tipProps })}
									<DropdownMenu.Trigger
										{...tipProps}
										type="button"
										aria-label={t('layout.pageOptions')}
										class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
									>
										<DotsHorizontal class="size-4" />
									</DropdownMenu.Trigger>
								{/snippet}
							</Tooltip>

							<DropdownMenu.Portal>
								<DropdownMenu.Content forceMount side="bottom" align="end" sideOffset={6}>
									{#snippet child({ wrapperProps, props, open: isOpen })}
										{#if isOpen}
											<div
												{...wrapperProps}
												style="{typeof wrapperProps.style === 'string'
													? wrapperProps.style
													: ''}; z-index: 60;"
											>
												<div
													{...props}
													in:menuTransition={{ duration: 140 }}
													out:menuTransition={{ duration: 110 }}
													class="w-60 rounded-md border border-line bg-surface-elevated p-2 text-xs text-ink outline-none"
													style="box-shadow: var(--shadow-popover);"
												>
													<!-- Font stack selector (Notion-style 3 cards) -->
													<div class="mb-2">
														<p
															class="mb-1.5 px-1 text-[10px] font-medium tracking-wide text-ink-muted uppercase"
														>
															{t('layout.font')}
														</p>
														<div class="grid grid-cols-3 gap-1">
															{#each FONT_OPTIONS as opt (opt.id)}
																{@const active = preferences.font === opt.id}
																<button
																	type="button"
																	onclick={() => preferences.setFont(opt.id)}
																	class="flex flex-col items-center rounded py-1.5 transition-colors {active
																		? 'bg-accent-soft text-accent'
																		: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
																>
																	<span
																		class="text-base leading-tight font-medium"
																		style={opt.sampleStyle}
																	>
																		Ag
																	</span>
																	<span class="mt-0.5 text-[10px]">{opt.label}</span>
																</button>
															{/each}
														</div>
													</div>

													<div class="my-2 h-px bg-line-subtle"></div>

													<!-- Interface style selector (Modern / Legacy) -->
													<div class="mb-2">
														<p
															class="mb-1.5 px-1 text-[10px] font-medium tracking-wide text-ink-muted uppercase"
														>
															{t('layout.uiTheme')}
														</p>
														<div class="grid grid-cols-2 gap-1">
															<button
																type="button"
																onclick={() => preferences.setUiTheme('modern')}
																class="flex items-center justify-center rounded py-1 text-[11px] transition-colors {preferences.uiTheme ===
																'modern'
																	? 'bg-accent-soft font-medium text-accent'
																	: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
															>
																{t('layout.uiModern')}
															</button>
															<button
																type="button"
																onclick={() => preferences.setUiTheme('legacy')}
																class="flex items-center justify-center rounded py-1 text-[11px] transition-colors {preferences.uiTheme ===
																'legacy'
																	? 'bg-accent-soft font-medium text-accent'
																	: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
															>
																{t('layout.uiLegacy')}
															</button>
														</div>
													</div>

													<div class="my-2 h-px bg-line-subtle"></div>

													<!-- Theme selector -->
													<div class="mb-2">
														<p
															class="mb-1.5 px-1 text-[10px] font-medium tracking-wide text-ink-muted uppercase"
														>
															{t('layout.theme')}
														</p>
														<div class="grid grid-cols-3 gap-1">
															{#each THEME_OPTIONS as opt (opt.id)}
																{@const active = theme.mode === opt.id}
																<button
																	type="button"
																	onclick={() => theme.set(opt.id)}
																	class="flex items-center justify-center gap-1 rounded py-1 text-[11px] transition-colors {active
																		? 'bg-accent-soft font-medium text-accent'
																		: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
																>
																	{#if opt.id === 'system'}
																		<Desktop class="size-3" />
																	{:else if opt.id === 'light'}
																		<Sun class="size-3" />
																	{:else}
																		<Moon class="size-3" />
																	{/if}
																	<span>{opt.label}</span>
																</button>
															{/each}
														</div>
													</div>

													<div class="my-2 h-px bg-line-subtle"></div>

													<!-- Language selector -->
													<div class="mb-2">
														<p
															class="mb-1.5 px-1 text-[10px] font-medium tracking-wide text-ink-muted uppercase"
														>
															{t('layout.language')}
														</p>
														<div class="grid grid-cols-3 gap-1">
															{#each LOCALES as loc (loc.id)}
																{@const active = i18n.locale === loc.id}
																<button
																	type="button"
																	onclick={() => i18n.set(loc.id)}
																	class="flex items-center justify-center rounded py-1 text-[11px] transition-colors {active
																		? 'bg-accent-soft font-medium text-accent'
																		: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
																>
																	{loc.label}
																</button>
															{/each}
														</div>
													</div>

													{#if !isMobile}
														<div class="my-2 h-px bg-line-subtle"></div>

														<!-- Full width toggle (classic Notion option, desktop only) -->
														<button
															type="button"
															role="switch"
															aria-checked={preferences.fullWidth}
															onclick={() => preferences.toggleFullWidth()}
															class="flex w-full items-center justify-between rounded px-1.5 py-1 text-xs text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
														>
															<span>{t('layout.fullWidth')}</span>
															<span
																class="relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors {preferences.fullWidth
																	? 'bg-accent'
																	: 'bg-line'}"
															>
																<span
																	class="inline-block size-3 rounded-full bg-white shadow-xs transition-transform {preferences.fullWidth
																		? 'translate-x-3.5'
																		: 'translate-x-0.5'}"
																></span>
															</span>
														</button>
													{/if}

													<div class="my-2 h-px bg-line-subtle"></div>

													<!-- Auto-refresh selector -->
													<div class="mb-1.5">
														<div class="mb-1.5 flex items-center justify-between px-1">
															<span
																class="text-[10px] font-medium tracking-wide text-ink-muted uppercase"
															>
																{t('layout.autoRefresh')}
															</span>
															<span class="text-[10px] text-ink-muted tabular-nums">
																{updatedTimeFull}
															</span>
														</div>
														<div class="grid grid-cols-4 gap-1">
															{#each REFRESH_OPTIONS as opt (opt.id)}
																{@const active = smokepingStore.refreshInterval === opt.id}
																<button
																	type="button"
																	onclick={() => smokepingStore.setRefreshInterval(opt.id)}
																	class="flex items-center justify-center rounded py-1 text-[11px] tabular-nums transition-colors {active
																		? 'bg-accent-soft font-medium text-accent'
																		: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
																>
																	{opt.label}
																</button>
															{/each}
														</div>
													</div>

													<!-- Manual refresh button -->
													<button
														type="button"
														onclick={() => smokepingStore.refreshAll(true)}
														disabled={smokepingStore.refreshing}
														class="flex w-full items-center justify-between rounded px-1.5 py-1 text-xs text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50"
													>
														<span class="inline-flex items-center gap-1.5">
															<Reload
																class="size-3.5 {smokepingStore.refreshing ? 'animate-spin' : ''}"
															/>
															<span>{t('layout.refreshNow')}</span>
														</span>
													</button>
												</div>
											</div>
										{/if}
									{/snippet}
								</DropdownMenu.Content>
							</DropdownMenu.Portal>
						</DropdownMenu.Root>
					</div>
				</header>

				{#if siteConfig.banner.enabled}
					<!-- Sticky zero-height overlay wrapper so banner fold animation never changes scrollHeight -->
					<div class="sticky top-9 z-20 h-0 overflow-visible">
						<div
							aria-hidden={!bannerVisible}
							class="grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] {bannerVisible
								? 'grid-rows-[1fr] opacity-100'
								: 'pointer-events-none grid-rows-[0fr] opacity-0'}"
						>
							<div class="overflow-hidden">
								<div
									class="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 border-b border-accent/20 bg-accent-soft px-4 py-1.5 text-xs text-accent transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] {bannerVisible
										? 'translate-y-0'
										: '-translate-y-1.5'}"
								>
									<span class="font-medium">
										{pickLocalized(siteConfig.banner.text, i18n.locale, '')}
									</span>
									{#if siteConfig.banner.links.length > 0}
										<div class="flex items-center gap-1.5">
											{#each siteConfig.banner.links as link (link.id)}
												<a
													href={link.href}
													target="_blank"
													rel="noopener noreferrer"
													tabindex={bannerVisible ? 0 : -1}
													class="inline-flex h-6 items-center gap-1.5 rounded border border-accent/45 px-2 text-[11px] font-medium text-accent transition-colors hover:bg-accent/12 active:scale-[0.98]"
												>
													{#if link.icon === 'github'}
														<GithubLogo class="size-3 shrink-0" />
													{:else}
														<Globe class="size-3 shrink-0" />
													{/if}
													<span>{pickLocalized(link.label, i18n.locale, link.id)}</span>
												</a>
											{/each}
										</div>
									{/if}
								</div>
							</div>
						</div>
					</div>
				{/if}

				<main
					class="flex-1 px-4 pb-4 sm:px-6 sm:pb-6 md:px-10 {siteConfig.banner.enabled
						? 'pt-20 sm:pt-15'
						: 'pt-4 sm:pt-6'}"
				>
					<div
						role="status"
						class="mx-auto {preferences.containerClass} mb-4 flex items-center justify-between gap-3 text-[11px] {syncWarning
							? 'rounded-md border border-status-warn/30 bg-status-warn-bg/45 px-3 py-1.5 text-status-warn'
							: 'px-0.5 text-ink-muted'}"
					>
						<div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
							{#if syncWarning}
								<ExclamationTriangle class="size-3.5 shrink-0" />
							{/if}

							{#if smokepingStore.sync}
								<span>{t('layout.syncCompleted')}</span>
								<span class="tabular-nums {syncWarning ? 'font-medium' : 'text-ink-secondary'}">
									{formatHktDateTime(smokepingStore.sync.completedAt, { seconds: true })}
								</span>
								{#if smokepingStore.syncFuture}
									<span class="opacity-50">/</span>
									<span>{t('layout.syncFuture')}</span>
								{:else if smokepingStore.syncStale}
									<span class="opacity-50">/</span>
									<span>{t('layout.syncStale')}</span>
								{/if}
							{/if}

							{#if smokepingStore.syncError}
								{#if smokepingStore.sync}
									<span class="opacity-50">/</span>
								{/if}
								<span>{t('layout.syncUnavailable')}</span>
							{:else if !smokepingStore.sync}
								<SkeletonBox width="180px" height="12px" radius="3px" />
							{/if}
						</div>

						<Tooltip text={t('layout.refreshNow')} side="bottom">
							{#snippet trigger({ props })}
								<button
									{...props}
									type="button"
									onclick={() => smokepingStore.refreshAll(true)}
									disabled={smokepingStore.refreshing}
									aria-label={t('layout.refreshNow')}
									class="flex size-5 shrink-0 items-center justify-center rounded transition-colors active:scale-95 disabled:opacity-50 {syncWarning
										? 'text-status-warn hover:bg-status-warn/15'
										: 'text-ink-muted hover:bg-surface-hover hover:text-ink'}"
								>
									<Reload class="size-3 {smokepingStore.refreshing ? 'animate-spin' : ''}" />
								</button>
							{/snippet}
						</Tooltip>
					</div>
					{@render children()}
				</main>
			</div>
		</div>
		<CommandPalette bind:open={commandOpen} />
		<SidePeek />
		<Toaster />
	</BitsTooltip.Provider>
</SkulletProvider>
