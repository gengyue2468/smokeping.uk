<script lang="ts">
	import '@fontsource/ibm-plex-mono/400.css';
	import '@fontsource/ibm-plex-mono/500.css';
	import '@fontsource/ibm-plex-mono/600.css';
	import '@fontsource/ibm-plex-mono/700.css';
	import '@fontsource/ibm-plex-sans/400.css';
	import '@fontsource/ibm-plex-sans/500.css';
	import '@fontsource/ibm-plex-sans/600.css';
	import '@fontsource/ibm-plex-sans/700.css';
	import '@fontsource/ibm-plex-serif/400.css';
	import '@fontsource/ibm-plex-serif/500.css';
	import '@fontsource/ibm-plex-serif/600.css';
	import '@fontsource/ibm-plex-serif/700.css';
	import 'skullet/styles.css';
	import './layout.css';
	import type { TransitionConfig } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { DropdownMenu, Tooltip as BitsTooltip } from 'bits-ui';
	import { animate } from 'motion';
	import { SkulletProvider } from 'skullet/svelte';
	import {
		Desktop,
		DotsHorizontal,
		DoubleArrowRight,
		HamburgerMenu,
		MagnifyingGlass,
		Moon,
		Reload,
		Sun
	} from 'svelte-radix';
	import faviconLight from '#lib/assets/favicon.ico';
	import faviconDark from '#lib/assets/favicon-dark.ico';
	import CommandPalette from '#lib/components/CommandPalette.svelte';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import Toaster from '#lib/components/Toaster.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import {
		LOCALES,
		activeItemIdFromPathname,
		chartHref,
		formatHktTime,
		i18n,
		preferences,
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
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let isMobile = $state(false);
	let sidebarOpen = $state(true);
	let sidebarPeeking = $state(false);
	let commandOpen = $state(false);
	let mainEl = $state<HTMLElement | null>(null);
	let peekCloseTimer: ReturnType<typeof setTimeout> | null = null;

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

	interface BreadcrumbCrumb {
		label: string;
		href?: string;
	}

	const breadcrumbs = $derived.by<BreadcrumbCrumb[]>(() => {
		const pathname = page.url.pathname;

		if (pathname.startsWith('/targets/')) {
			const fullId = targetIdFromPathParam(pathname.slice('/targets/'.length));
			if (!fullId) return [];
			const segments = fullId.split('.');
			const crumbs: BreadcrumbCrumb[] = [];
			for (let i = 0; i < segments.length; i++) {
				const id = segments.slice(0, i + 1).join('.');
				const t = smokepingStore.targetById.get(id);
				const isLast = i === segments.length - 1;
				crumbs.push({
					label: t?.menu ?? segments[i],
					href: isLast ? undefined : targetHref(id)
				});
			}
			return crumbs;
		}

		if (pathname.startsWith('/charts/')) {
			const chartId = decodeURIComponent(pathname.slice('/charts/'.length).split('/')[0] ?? '');
			const def = smokepingStore.manifest?.presentation.charts.find((c) => c.id === chartId);
			return [
				{ label: t('sidebar.navChart'), href: chartHref(chartId || 'loss') },
				{ label: def?.title ?? def?.menu ?? chartId }
			];
		}

		return [];
	});

	const updatedTimeFull = $derived(formatHktTime(smokepingStore.summary?.generatedAt));

	$effect(() => theme.init());
	$effect(() => preferences.init());
	$effect(() => i18n.init());
	$effect(() => smokepingStore.init());
	$effect(() => {
		const mq = window.matchMedia('(max-width: 767px)');
		const syncMobile = (matches: boolean) => {
			isMobile = matches;
			if (matches) {
				sidebarOpen = false;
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
	});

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
		sidebarOpen = !sidebarOpen;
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

	function pageEnter(node: HTMLElement) {
		const controls = animate(
			node,
			{ opacity: [0, 1], y: [6, 0] },
			{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }
		);
		return {
			destroy() {
				controls.stop();
			}
		};
	}
</script>

<svelte:head>
	<title>smokeping.uk</title>
	<link rel="icon" href={faviconLight} media="(prefers-color-scheme: light)" />
	<link rel="icon" href={faviconDark} media="(prefers-color-scheme: dark)" />
</svelte:head>

<SkulletProvider theme={skulletTheme} mode={theme.resolved} reveal="together">
	<BitsTooltip.Provider delayDuration={300}>
		<div class="flex h-screen overflow-hidden bg-surface text-ink">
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
					onclick={() => (sidebarOpen = false)}
					aria-label={t('layout.closeSidebar')}
					class="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px]"
				></button>
			{/if}

			<Sidebar
				open={sidebarOpen}
				peeking={sidebarPeeking}
				mobile={isMobile}
				groups={smokepingStore.sidebarGroups}
				loading={smokepingStore.loadingManifest}
				error={smokepingStore.manifestError}
				activeNav={smokepingStore.activeNav}
				{activeItemId}
				onToggle={toggleSidebar}
				onNavigate={() => {
					if (isMobile) sidebarOpen = false;
				}}
				onOpenSearch={() => {
					if (isMobile) sidebarOpen = false;
					commandOpen = !commandOpen;
				}}
				onPeekEnter={openPeek}
				onPeekLeave={scheduleClosePeek}
				onSelectNav={handleSelectNav}
				onRetry={() => smokepingStore.loadManifest()}
			/>

			<div class="flex min-w-0 flex-1 flex-col">
				<header
					class="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-line-subtle pr-2.5 {sidebarOpen &&
					!isMobile
						? 'pl-5'
						: 'pl-3'}"
				>
					<div class="flex min-w-0 items-center gap-1.5 text-[13px] sm:gap-2">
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

						<a
							href="/"
							onclick={() => smokepingStore.setNav('home')}
							class="shrink-0 font-semibold tracking-tight text-ink transition-opacity hover:opacity-80"
						>
							smokeping.uk
						</a>
						{#each breadcrumbs as crumb, idx (`${crumb.label}-${idx}`)}
							{@const isLast = idx === breadcrumbs.length - 1}
							<span class="text-ink-muted {isLast ? '' : 'hidden sm:inline'}">/</span>
							{#if crumb.href}
								<a
									href={crumb.href}
									class="hidden truncate text-ink-secondary transition-colors hover:text-ink sm:inline"
								>
									{crumb.label}
								</a>
							{:else}
								<span class="truncate font-medium text-ink">{crumb.label}</span>
							{/if}
						{/each}
					</div>

					<!-- Top-right: mobile quick search + single Notion-style menu -->
					<div class="flex shrink-0 items-center gap-0.5">
						<button
							type="button"
							onclick={() => (commandOpen = true)}
							aria-label={t('common.search')}
							class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95 md:hidden"
						>
							<MagnifyingGlass class="size-3.5" />
						</button>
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
																		? 'bg-notion-blue-bg text-accent'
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
																		? 'bg-notion-blue-bg font-medium text-accent'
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
														<div class="grid grid-cols-2 gap-1">
															{#each LOCALES as loc (loc.id)}
																{@const active = i18n.locale === loc.id}
																<button
																	type="button"
																	onclick={() => i18n.set(loc.id)}
																	class="flex items-center justify-center rounded py-1 text-[11px] transition-colors {active
																		? 'bg-notion-blue-bg font-medium text-accent'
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
																		? 'bg-notion-blue-bg font-medium text-accent'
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

				<main
					bind:this={mainEl}
					class="sidebar-scroll flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6 md:px-10"
				>
					{#key page.url.pathname}
						<div use:pageEnter>
							{@render children()}
						</div>
					{/key}
				</main>
			</div>
		</div>
		<CommandPalette bind:open={commandOpen} />
		<Toaster />
	</BitsTooltip.Provider>
</SkulletProvider>
