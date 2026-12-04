<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import { DropdownMenu } from 'bits-ui';
	import { animate } from 'motion';
	import { Skeleton } from 'skullet/svelte';
	import {
		ChevronDown,
		ChevronLeft,
		ChevronRight,
		DotsHorizontal,
		ArrowTopRight,
		Link2,
		PanelLeft,
		Reload
	} from 'svelte-radix';
	import ChartMetricIcon from '#lib/components/ChartMetricIcon.svelte';
	import NavIcon from '#lib/components/NavIcon.svelte';
	import SidePeekIcon from '#lib/components/SidePeekIcon.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import {
		DEFAULT_NAV_ITEMS,
		SAMPLE_SIDEBAR_GROUPS,
		appState,
		appStore,
		i18n,
		itemHref,
		preferences,
		resolveChartLabel,
		resolveGroupLabel,
		resolveNavDisplay,
		resolveTargetLabel,
		sidePeek,
		t,
		toast,
		type FontStack,
		type Locale,
		type NavId,
		type NavItem,
		type SidebarGroup
	} from '#lib';

	interface Props {
		open: boolean;
		peeking?: boolean;
		mobile?: boolean;
		navItems?: NavItem[];
		groups: SidebarGroup[];
		loading?: boolean;
		error?: string | null;
		activeNav: NavId;
		activeItemId: string | null;
		onToggle: () => void;
		onSelectNav: (nav: NavId) => void;
		onNavigate?: () => void;
		onOpenSearch?: () => void;
		onPeekEnter?: () => void;
		onPeekLeave?: () => void;
		onRetry?: () => void;
	}

	let {
		open,
		peeking = false,
		mobile = false,
		navItems = DEFAULT_NAV_ITEMS,
		groups,
		loading = false,
		error = null,
		activeNav,
		activeItemId,
		onToggle,
		onSelectNav,
		onNavigate,
		onOpenSearch,
		onPeekEnter,
		onPeekLeave,
		onRetry
	}: Props = $props();

	let spacerEl = $state<HTMLDivElement | null>(null);
	let asideEl = $state<HTMLElement | null>(null);
	let navScrollEl = $state<HTMLDivElement | null>(null);
	let canScrollNavLeft = $state(false);
	let canScrollNavRight = $state(false);
	let openMenuId = $state<string | null>(null);
	const collapsedGroups = $derived(appState.state.collapsedGroups);

	function updateNavScrollButtons() {
		const el = navScrollEl;
		if (!el) {
			canScrollNavLeft = false;
			canScrollNavRight = false;
			return;
		}
		canScrollNavLeft = el.scrollLeft > 2;
		canScrollNavRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
	}

	function scrollNav(direction: -1 | 1) {
		const el = navScrollEl;
		if (!el) return;
		const step = Math.max(100, Math.round(el.clientWidth * 0.6));
		el.scrollBy({ left: direction * step, behavior: 'smooth' });
	}

	function toggleGroup(groupId: string) {
		appStore.getState().toggleGroupCollapsed(groupId);
	}

	function groupCollapse(node: Element): TransitionConfig {
		const height = parseFloat(getComputedStyle(node).height);
		return {
			duration: 170,
			easing: easeOutExpo,
			css: (t) => `overflow: hidden; opacity: ${t}; height: ${t * height}px;`
		};
	}

	let hasMountedSpacer = false;
	let hasMountedAside = false;

	function easeOutExpo(t: number): number {
		return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
	}

	function dropdownTransition(
		_node: Element,
		params: { duration?: number } = {}
	): TransitionConfig {
		return {
			duration: params.duration ?? 140,
			easing: easeOutExpo,
			css: (t) =>
				`opacity: ${t}; transform: translateX(${(1 - t) * -4}px) scale(${0.96 + 0.04 * t});`
		};
	}

	async function copyText(text: string, label: string) {
		try {
			await navigator.clipboard.writeText(text);
			toast.success(label);
		} catch {
			toast.error(t('toast.copyFailed'));
		}
	}

	const effectiveActiveNav = $derived<NavId>(
		navItems.some((item) => item.id === activeNav) ? activeNav : 'home'
	);

	const navItemsKey = $derived(navItems.map((item) => item.id).join('|'));

	const SIDEBAR_WIDTH = 268;
	const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
	const NAV_BTN_BASE_WIDTH = 28;
	const NAV_BTN_GAP = 2;
	const NAV_LABEL_GAP = 5;
	const NAV_LABEL_EXTRA_PAD = 2;

	$effect(() => {
		void navScrollEl;
		void navItemsKey;
		void effectiveActiveNav;
		void preferences.font;
		void i18n.locale;
		const id = requestAnimationFrame(() => updateNavScrollButtons());
		return () => cancelAnimationFrame(id);
	});

	const isInitialLoading = $derived(loading && groups.length === 0);
	const isFloating = $derived(!mobile && !open);
	const isVisible = $derived(open || (!mobile && peeking));
	const isDockedSpacer = $derived(open && !mobile);

	const visibleGroups = $derived<SidebarGroup[]>(
		effectiveActiveNav === 'home' ? groups : groups.filter((g) => g.navId === effectiveActiveNav)
	);

	interface MajorSection {
		id: NavId;
		label: string;
		subgroups: SidebarGroup[];
		flat: boolean;
	}

	function groupIntoMajorSections(list: SidebarGroup[]): MajorSection[] {
		const navById = new Map<string, NavItem>(navItems.map((n) => [n.id, n]));
		const order: NavId[] = navItems.filter((n) => n.id !== 'home').map((n) => n.id);
		const byNav = new Map<NavId, SidebarGroup[]>();

		for (const g of list) {
			const bucket = byNav.get(g.navId) ?? [];
			bucket.push(g);
			byNav.set(g.navId, bucket);
			if (!order.includes(g.navId)) {
				order.push(g.navId);
			}
		}

		const sections: MajorSection[] = [];
		for (const id of order) {
			const subgroups = byNav.get(id);
			if (!subgroups || subgroups.length === 0) continue;
			const navItem = navById.get(id) ?? { id, label: subgroups[0].label, icon: 'folder' as const };
			const rawLabel = navItem.label;
			const { label } = resolveNavDisplay(navItem, i18n.locale);
			const flat = subgroups.length === 1 && subgroups[0].label === rawLabel;
			sections.push({ id, label, subgroups, flat });
		}
		return sections;
	}

	$effect(() => {
		const showSpacer = isDockedSpacer;
		if (!spacerEl) return;

		if (!hasMountedSpacer) {
			hasMountedSpacer = true;
			spacerEl.style.width = showSpacer ? `${SIDEBAR_WIDTH}px` : '0px';
			return;
		}

		const widthAnim = animate(
			spacerEl,
			{ width: showSpacer ? `${SIDEBAR_WIDTH}px` : '0px' },
			{ duration: 0.24, ease: EASE_OUT_EXPO }
		);

		return () => widthAnim.stop();
	});

	$effect(() => {
		const visible = isVisible;
		if (!asideEl) return;

		if (!hasMountedAside) {
			hasMountedAside = true;
			asideEl.style.transform = visible
				? 'translateX(0px)'
				: `translateX(-${SIDEBAR_WIDTH + 12}px)`;
			asideEl.style.opacity = visible ? '1' : '0';
			return;
		}

		const slideAnim = animate(
			asideEl,
			{
				x: visible ? 0 : -(SIDEBAR_WIDTH + 12),
				opacity: visible ? 1 : 0
			},
			{ duration: visible ? 0.22 : 0.18, ease: EASE_OUT_EXPO }
		);

		return () => slideAnim.stop();
	});

	interface NavMotionParams {
		nav: NavId;
		items: NavItem[];
		itemsKey: string;
		font: FontStack;
		locale: Locale;
	}

	function navMotion(container: HTMLDivElement, params: NavMotionParams) {
		let running: Array<{ stop: () => void }> = [];
		let scrollCheckTimer: ReturnType<typeof setTimeout> | null = null;

		function stopAll() {
			for (const anim of running) anim.stop();
			running = [];
			if (scrollCheckTimer !== null) {
				clearTimeout(scrollCheckTimer);
				scrollCheckTimer = null;
			}
		}

		function ensureNavVisible(targetX: number, targetWidth: number) {
			const el = navScrollEl;
			if (!el) return;
			const pad = 28;
			const itemLeft = targetX;
			const itemRight = targetX + targetWidth;
			const viewLeft = el.scrollLeft;
			const viewRight = viewLeft + el.clientWidth;

			if (itemLeft < viewLeft + pad) {
				el.scrollTo({ left: Math.max(0, itemLeft - pad), behavior: 'smooth' });
			} else if (itemRight > viewRight - pad) {
				el.scrollTo({ left: itemRight - el.clientWidth + pad, behavior: 'smooth' });
			}
		}

		function apply(currentNav: NavId, items: NavItem[], immediate: boolean, ensureVisible = false) {
			stopAll();

			const activeIndex = items.findIndex((item) => item.id === currentNav);
			if (activeIndex === -1) return;

			const pill = container.querySelector<HTMLDivElement>('[data-nav-pill]');
			const activeText = container.querySelector<HTMLSpanElement>(
				`[data-nav-text="${CSS.escape(currentNav)}"]`
			);
			const activeTextWidth = activeText ? Math.ceil(activeText.getBoundingClientRect().width) : 0;
			const targetX = activeIndex * (NAV_BTN_BASE_WIDTH + NAV_BTN_GAP);
			const targetWidth =
				NAV_BTN_BASE_WIDTH + NAV_LABEL_GAP + activeTextWidth + NAV_LABEL_EXTRA_PAD;

			if (immediate) {
				if (pill) {
					pill.style.transform = `translateX(${targetX}px)`;
					pill.style.width = `${targetWidth}px`;
				}
				for (const item of items) {
					const escaped = CSS.escape(item.id);
					const wrap = container.querySelector<HTMLSpanElement>(`[data-nav-wrap="${escaped}"]`);
					const text = container.querySelector<HTMLSpanElement>(`[data-nav-text="${escaped}"]`);
					if (!wrap || !text) continue;
					const isCurrent = item.id === currentNav;
					const textW = Math.ceil(text.getBoundingClientRect().width);
					wrap.style.width = isCurrent ? `${textW + NAV_LABEL_EXTRA_PAD}px` : '0px';
					wrap.style.marginLeft = isCurrent ? `${NAV_LABEL_GAP}px` : '0px';
					wrap.style.opacity = isCurrent ? '1' : '0';
				}
				updateNavScrollButtons();
				if (ensureVisible) ensureNavVisible(targetX, targetWidth);
				return;
			}

			if (pill) {
				running.push(
					animate(
						pill,
						{ x: targetX, width: `${targetWidth}px` },
						{ duration: 0.22, ease: EASE_OUT_EXPO }
					)
				);
			}

			for (const item of items) {
				const escaped = CSS.escape(item.id);
				const wrap = container.querySelector<HTMLSpanElement>(`[data-nav-wrap="${escaped}"]`);
				const text = container.querySelector<HTMLSpanElement>(`[data-nav-text="${escaped}"]`);
				if (!wrap || !text) continue;
				const isCurrent = item.id === currentNav;
				const textW = Math.ceil(text.getBoundingClientRect().width);
				running.push(
					animate(
						wrap,
						{
							width: isCurrent ? `${textW + NAV_LABEL_EXTRA_PAD}px` : '0px',
							marginLeft: isCurrent ? `${NAV_LABEL_GAP}px` : '0px',
							opacity: isCurrent ? 1 : 0
						},
						{ duration: 0.22, ease: EASE_OUT_EXPO }
					)
				);
			}

			if (ensureVisible) ensureNavVisible(targetX, targetWidth);
			updateNavScrollButtons();
			scrollCheckTimer = setTimeout(() => {
				scrollCheckTimer = null;
				updateNavScrollButtons();
			}, 240);
		}

		let prevNav = params.nav;
		let prevFont = params.font;
		let prevLocale = params.locale;
		let prevItemsKey = params.itemsKey;
		apply(params.nav, params.items, true);

		const ro = new ResizeObserver(() => {
			updateNavScrollButtons();
		});
		ro.observe(container);
		if (navScrollEl) ro.observe(navScrollEl);

		return {
			update(next: NavMotionParams) {
				const layoutChanged =
					next.font !== prevFont || next.locale !== prevLocale || next.itemsKey !== prevItemsKey;
				const navChanged = next.nav !== prevNav;
				prevNav = next.nav;
				prevFont = next.font;
				prevLocale = next.locale;
				prevItemsKey = next.itemsKey;
				if (layoutChanged) {
					requestAnimationFrame(() => apply(next.nav, next.items, true, navChanged));
				} else {
					apply(next.nav, next.items, false, navChanged);
				}
			},
			destroy() {
				stopAll();
				ro.disconnect();
			}
		};
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
			event.preventDefault();
			onOpenSearch?.();
		}
	}
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#snippet sidebarItemRow(item: SidebarGroup['items'][number], nested = false)}
	{@const isSelected = activeItemId === item.id}
	{@const href = itemHref(item)}
	{@const menuOpen = openMenuId === item.id}
	<li class="group/item relative flex items-center">
		{#if isSelected}
			<span
				aria-hidden="true"
				class="pointer-events-none absolute top-1.5 bottom-1.5 left-0.5 w-0.5 rounded-full bg-accent"
			></span>
		{/if}
		<a
			{href}
			onclick={() => onNavigate?.()}
			aria-current={isSelected ? 'page' : undefined}
			class="flex min-w-0 flex-1 items-center rounded py-1 pr-7 text-left text-[13px] transition-colors active:scale-[0.99] {nested
				? 'pl-5'
				: 'pl-2.5'} {isSelected
				? 'bg-surface-active font-medium text-ink'
				: 'text-ink/85 hover:bg-surface-hover hover:text-ink'}"
		>
			{#if item.kind === 'chart' && item.chartId}
				<span class="inline-flex min-w-0 items-center gap-1.5">
					<ChartMetricIcon chartId={item.chartId} />
					<span class="truncate">{resolveChartLabel(item.chartId, item.label, i18n.locale)}</span>
				</span>
			{:else}
				<TargetLabel
					text={item.targetId
						? resolveTargetLabel(item.targetId, item.label, i18n.locale)
						: item.label}
				/>
			{/if}
		</a>

		<DropdownMenu.Root
			open={menuOpen}
			onOpenChange={(next) => {
				openMenuId = next ? item.id : null;
			}}
		>
			<DropdownMenu.Trigger
				type="button"
				aria-label={t('sidebar.moreActions', { label: item.label })}
				class="absolute right-1 flex size-5 items-center justify-center rounded text-ink-muted transition-opacity hover:bg-surface-active hover:text-ink {menuOpen ||
				mobile
					? 'opacity-100'
					: 'opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100'}"
			>
				<DotsHorizontal class="size-3.5" />
			</DropdownMenu.Trigger>

			<DropdownMenu.Portal>
				<DropdownMenu.Content forceMount side="right" align="start" sideOffset={8}>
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
									in:dropdownTransition={{ duration: 140 }}
									out:dropdownTransition={{ duration: 110 }}
									class="min-w-40 rounded-md border border-line bg-surface-elevated p-1 text-xs text-ink outline-none"
									style="box-shadow: var(--shadow-popover);"
								>
									{#if item.kind === 'target' && item.targetId}
										{@const tid = item.targetId}
										<DropdownMenu.Item
											onSelect={() => {
												sidePeek.openTarget(tid);
												onNavigate?.();
											}}
											class="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-ink-secondary transition-colors outline-none data-highlighted:bg-surface-hover data-highlighted:text-ink"
										>
											<SidePeekIcon class="size-3.5" />
											<span>{t('common.openInSidePeek')}</span>
										</DropdownMenu.Item>
									{/if}

									<DropdownMenu.Item
										onSelect={() => {
											window.open(href, '_blank', 'noopener,noreferrer');
										}}
										class="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-ink-secondary transition-colors outline-none data-highlighted:bg-surface-hover data-highlighted:text-ink"
									>
										<ArrowTopRight class="size-3.5 shrink-0" />
										<span>{t('common.openInNewTab')}</span>
									</DropdownMenu.Item>

									<DropdownMenu.Item
										onSelect={() => {
											void copyText(
												new URL(href, window.location.origin).href,
												t('toast.linkCopied')
											);
										}}
										class="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-ink-secondary transition-colors outline-none data-highlighted:bg-surface-hover data-highlighted:text-ink"
									>
										<Link2 class="size-3.5 shrink-0" />
										<span>{t('common.copyLink')}</span>
									</DropdownMenu.Item>
								</div>
							</div>
						{/if}
					{/snippet}
				</DropdownMenu.Content>
			</DropdownMenu.Portal>
		</DropdownMenu.Root>
	</li>
{/snippet}

<!-- Layout spacer for docked mode -->
<div
	bind:this={spacerEl}
	aria-hidden="true"
	class="h-svh shrink-0"
	style="width: {isDockedSpacer ? `${SIDEBAR_WIDTH}px` : '0px'};"
></div>

<aside
	bind:this={asideEl}
	inert={!isVisible}
	aria-label="Sidebar navigation"
	aria-hidden={!isVisible}
	onmouseenter={() => {
		if (isFloating) onPeekEnter?.();
	}}
	onmouseleave={() => {
		if (isFloating && openMenuId === null) onPeekLeave?.();
	}}
	class="fixed left-0 flex flex-col overflow-hidden bg-surface-secondary select-none {mobile
		? 'top-0 bottom-0 z-50 border-r border-line'
		: isFloating
			? 'top-10 bottom-3 z-40 rounded-r-md border border-l-0 border-line'
			: 'top-0 bottom-0 z-40 border-r border-line-subtle'} {isVisible ? '' : 'pointer-events-none'}"
	style="width: {SIDEBAR_WIDTH}px; {isFloating || mobile
		? 'box-shadow: var(--shadow-popover);'
		: ''}"
>
	<!-- Top row: sidebar toggle button only (shown in docked mode) -->
	{#if !isFloating}
		<div class="flex h-9 shrink-0 items-center px-2.5">
			<Skeleton id="sidebar-toggle" loading={isInitialLoading} label="Loading sidebar">
				<Tooltip text={t('layout.closeSidebar')} side="right">
					{#snippet trigger({ props })}
						<button
							{...props}
							type="button"
							onclick={onToggle}
							aria-label={t('layout.closeSidebar')}
							class="skullet-block flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
						>
							<PanelLeft class="size-4" />
						</button>
					{/snippet}
				</Tooltip>
			</Skeleton>
		</div>
	{/if}

	<!-- Command palette search trigger -->
	<div class="px-2.5 pb-2.5 {isFloating ? 'pt-2.5' : ''}">
		<Skeleton id="sidebar-search" loading={isInitialLoading}>
			<button
				type="button"
				onclick={() => onOpenSearch?.()}
				aria-label={t('sidebar.openQuickSearch')}
				class="skullet-block flex w-full items-center justify-between gap-2 rounded-md border border-line bg-surface-tertiary/60 px-2.5 py-1 text-left transition-colors hover:border-line-strong hover:bg-surface"
			>
				<span class="truncate text-[13px] text-ink-muted">{t('sidebar.searchPlaceholder')}</span>
				<kbd
					class="shrink-0 rounded-sm bg-surface-hover px-1.5 py-0.5 text-[11px] leading-none text-ink-muted"
				>
					Ctrl+K
				</kbd>
			</button>
		</Skeleton>
	</div>

	<!-- Quick navigation row -->
	<nav aria-label="Primary sections" class="px-2.5 pb-2">
		<Skeleton id="sidebar-nav" loading={isInitialLoading}>
			<div class="relative isolate max-w-full min-w-0">
				{#if canScrollNavLeft}
					<div
						class="skullet-ignore pointer-events-none absolute top-0 bottom-0 left-0 z-20 flex items-center bg-gradient-to-r from-surface-secondary via-surface-secondary/90 to-transparent pr-2.5"
					>
						<button
							type="button"
							onclick={() => scrollNav(-1)}
							aria-label={t('common.scrollTabsLeft')}
							class="pointer-events-auto flex size-6 items-center justify-center rounded border border-line-subtle bg-surface-secondary text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
						>
							<ChevronLeft class="size-3.5" />
						</button>
					</div>
				{/if}

				<div
					bind:this={navScrollEl}
					onscroll={updateNavScrollButtons}
					class="no-scrollbar max-w-full overflow-x-auto"
				>
					<div
						use:navMotion={{
							nav: effectiveActiveNav,
							items: navItems,
							itemsKey: navItemsKey,
							font: preferences.font,
							locale: i18n.locale
						}}
						class="relative inline-flex min-w-full items-center gap-0.5"
					>
						<div
							data-nav-pill
							aria-hidden="true"
							class="skullet-ignore pointer-events-none absolute top-0 left-0 h-7 rounded bg-surface-active"
						></div>

						{#each navItems as nav (nav.id)}
							{@const isActive = effectiveActiveNav === nav.id}
							{@const display = resolveNavDisplay(nav, i18n.locale)}
							<Tooltip
								text={display.label}
								side="bottom"
								disabled={isActive && display.label === display.shortLabel}
							>
								{#snippet trigger({ props })}
									<button
										{...props}
										type="button"
										onclick={() => onSelectNav(nav.id)}
										aria-current={isActive ? 'page' : undefined}
										class="skullet-block relative z-10 flex h-7 shrink-0 items-center rounded px-1.5 text-[13px] transition-colors {isActive
											? 'text-ink'
											: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
									>
										<NavIcon icon={display.icon} class="size-4 shrink-0" />
										<span
											data-nav-wrap={nav.id}
											class="inline-flex overflow-hidden whitespace-nowrap"
											style="width: 0px; margin-left: 0px; opacity: 0;"
										>
											<span data-nav-text={nav.id} class="font-medium">{display.shortLabel}</span>
										</span>
									</button>
								{/snippet}
							</Tooltip>
						{/each}
					</div>
				</div>

				{#if canScrollNavRight}
					<div
						class="skullet-ignore pointer-events-none absolute top-0 right-0 bottom-0 z-20 flex items-center bg-gradient-to-l from-surface-secondary via-surface-secondary/90 to-transparent pl-2.5"
					>
						<button
							type="button"
							onclick={() => scrollNav(1)}
							aria-label={t('common.scrollTabsRight')}
							class="pointer-events-auto flex size-6 items-center justify-center rounded border border-line-subtle bg-surface-secondary text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
						>
							<ChevronRight class="size-3.5" />
						</button>
					</div>
				{/if}
			</div>
		</Skeleton>
	</nav>

	<!-- Grouped item list -->
	<div class="sidebar-scroll flex-1 overflow-y-auto px-2 pb-4">
		<Skeleton
			id="sidebar-targets"
			data={isInitialLoading ? null : visibleGroups}
			sample={SAMPLE_SIDEBAR_GROUPS}
			empty={!loading && !error && visibleGroups.length === 0}
			error={error && groups.length === 0 ? error : undefined}
			label="Loading targets"
		>
			{#snippet children(renderedGroups: SidebarGroup[])}
				{#each groupIntoMajorSections(renderedGroups) as section (section.id)}
					{@const sectionKey = `major:${section.id}`}
					{@const isSectionCollapsed = !!collapsedGroups[sectionKey]}
					<section class="mt-3.5 first:mt-1">
						<button
							type="button"
							onclick={() => toggleGroup(sectionKey)}
							aria-expanded={!isSectionCollapsed}
							class="group/hdr mb-0.5 flex w-full items-center justify-between rounded px-2 py-1 text-left text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-secondary"
						>
							<span class="truncate">{section.label}</span>
							{#if isSectionCollapsed}
								<ChevronRight class="size-3 shrink-0 opacity-80" />
							{:else}
								<ChevronDown
									class="size-3 shrink-0 transition-opacity {mobile
										? 'opacity-70'
										: 'opacity-0 group-hover/hdr:opacity-70'}"
								/>
							{/if}
						</button>

						{#if !isSectionCollapsed}
							<div transition:groupCollapse>
								{#if section.flat}
									<ul class="space-y-0.5">
										{#each section.subgroups[0].items as item (item.id)}
											{@render sidebarItemRow(item, false)}
										{/each}
									</ul>
								{:else}
									<div class="space-y-0.5">
										{#each section.subgroups as sub (sub.id)}
											{@const subKey = `sub:${sub.id}`}
											{@const isSubCollapsed = !!collapsedGroups[subKey]}
											<div>
												<button
													type="button"
													onclick={() => toggleGroup(subKey)}
													aria-expanded={!isSubCollapsed}
													class="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[13px] font-medium text-ink/85 transition-colors hover:bg-surface-hover hover:text-ink"
												>
													{#if isSubCollapsed}
														<ChevronRight class="size-3.5 shrink-0 text-ink-muted" />
													{:else}
														<ChevronDown class="size-3.5 shrink-0 text-ink-muted" />
													{/if}
													<TargetLabel
														text={resolveGroupLabel(sub.id, sub.label, i18n.locale)}
														class="min-w-0 flex-1"
													/>
													<span
														class="shrink-0 text-[11px] font-normal text-ink-muted tabular-nums"
													>
														{sub.items.length}
													</span>
												</button>

												{#if !isSubCollapsed}
													<ul transition:groupCollapse class="mt-0.5 space-y-0.5">
														{#each sub.items as item (item.id)}
															{@render sidebarItemRow(item, true)}
														{/each}
													</ul>
												{/if}
											</div>
										{/each}
									</div>
								{/if}
							</div>
						{/if}
					</section>
				{/each}
			{/snippet}

			{#snippet emptyMessage()}
				<p class="px-2 py-6 text-center text-xs text-ink-muted">{t('common.noMatchingItems')}</p>
			{/snippet}

			{#snippet errorMessage(err)}
				<div class="space-y-2 px-2 py-6 text-center">
					<p class="text-xs text-status-error">{String(err)}</p>
					{#if onRetry}
						<button
							type="button"
							onclick={onRetry}
							class="inline-flex items-center gap-1.5 rounded border border-line px-2.5 py-1 text-xs text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
						>
							<Reload class="size-3" />
							<span>{t('common.retry')}</span>
						</button>
					{/if}
				</div>
			{/snippet}
		</Skeleton>
	</div>
</aside>
