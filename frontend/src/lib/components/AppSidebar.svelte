<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import CanonicalIcon from '#lib/ui/icon/CanonicalIcon.svelte';
	import { i18n, LOCALES, t, toast, theme } from '#lib';
	import {
		resolveChartLabel,
		resolveGroupLabel,
		resolveNavDisplay,
		resolveTargetLabel,
		siteConfig,
		type NavIconKind
	} from '#lib/config/index.js';
	import {
		itemHref,
		resolveNavIdFromPathname,
		type NavId,
		type NavItem,
		type SidebarItem
	} from '#lib/utils/navigation.js';
	import type { ThemeMode } from '#lib/stores/store.svelte.js';
	import { smokepingStore } from '#lib/stores/smokeping.svelte.js';

	interface Props {
		open: boolean;
		mobileOpen: boolean;
		onCloseMobile: () => void;
		onToggleMobile: () => void;
		onToggle: () => void;
	}

	let { open, mobileOpen, onCloseMobile, onToggleMobile, onToggle }: Props = $props();

	const navItems = $derived(smokepingStore.navItems);
	let openGroups = $state<Record<string, boolean>>({});
	let closedCategories = $state<Record<string, boolean>>({});
	const brandParts = $derived.by(() => {
		const title = siteConfig.title;
		const dot = title.indexOf('.');
		if (dot <= 0) return { base: title, suffix: '' };
		return { base: title.slice(0, dot), suffix: title.slice(dot) };
	});

	const NAV_ICONS: Record<NavIconKind, string> = {
		home: 'switcher-dashboard',
		chart: 'chart',
		server: 'machines',
		network: 'connected',
		globe: 'map',
		layers: 'containers',
		cloud: 'cluster-host',
		folder: 'folder'
	};

	const THEME_OPTIONS: Array<{
		id: ThemeMode;
		labelKey: 'layout.themeAuto' | 'layout.themeLight' | 'layout.themeDark';
	}> = [
		{ id: 'system', labelKey: 'layout.themeAuto' },
		{ id: 'light', labelKey: 'layout.themeLight' },
		{ id: 'dark', labelKey: 'layout.themeDark' }
	];

	function normalizePath(value: string): string {
		try {
			return decodeURIComponent(value);
		} catch {
			return value;
		}
	}

	const activeNavId = $derived.by<NavId | null>(() =>
		resolveNavIdFromPathname(page.url.pathname, navItems, smokepingStore.targetById)
	);

	function isActive(id: NavId): boolean {
		return activeNavId === id;
	}

	function isGroupOpen(id: NavId): boolean {
		return openGroups[id] ?? false;
	}

	function setGroupOpen(id: NavId) {
		if (openGroups[id]) return;
		openGroups = { ...openGroups, [id]: true };
	}

	function toggleGroup(id: NavId) {
		if (!open && !mobileOpen) {
			onToggle();
			openGroups = { ...openGroups, [id]: true };
			return;
		}
		openGroups = { ...openGroups, [id]: !isGroupOpen(id) };
	}

	$effect(() => {
		const id = activeNavId;
		untrack(() => {
			if (!id || id === 'home') return;
			if (navItems.some((item) => item.id === id && item.children.length > 0)) {
				setGroupOpen(id);
			}
		});
	});

	function childHref(item: SidebarItem): string {
		return itemHref(item);
	}

	function childLabel(item: SidebarItem): string {
		if (item.kind === 'all') return t('common.all');
		if (item.kind === 'chart') {
			return resolveChartLabel(item.chartId ?? '', item.label, i18n.locale);
		}
		if (item.kind === 'category' && item.targetId) {
			return resolveGroupLabel(item.targetId, item.label, i18n.locale);
		}
		if (item.kind === 'target' && item.targetId) {
			return resolveTargetLabel(item.targetId, item.label, i18n.locale);
		}
		return item.label;
	}

	function isChildActive(item: SidebarItem): boolean {
		if (item.kind === 'category') return false;
		const current = page.url;
		const target = new URL(childHref(item), current.origin);
		return normalizePath(current.pathname) === normalizePath(target.pathname);
	}

	function childCount(item: SidebarItem): number {
		if (item.kind === 'target' || item.kind === 'chart') return 1;
		if (item.kind === 'category') {
			return (item.children ?? []).reduce((sum, child) => sum + childCount(child), 0);
		}
		return 0;
	}

	function isCategoryOpen(id: string): boolean {
		return !closedCategories[id];
	}

	function toggleCategory(id: string) {
		closedCategories = { ...closedCategories, [id]: !closedCategories[id] };
	}

	function selectLocale(id: string) {
		const locale = id as (typeof LOCALES)[number]['id'];
		i18n.set(locale);
		const label = LOCALES.find((option) => option.id === locale)?.label ?? locale;
		toast.success(t('toast.languageChanged', { label }));
	}

	function navLabel(item: NavItem): string {
		return resolveNavDisplay(item, i18n.locale).label;
	}

	function navIcon(item: NavItem): string {
		return NAV_ICONS[resolveNavDisplay(item, i18n.locale).icon] ?? 'switcher-dashboard';
	}
</script>

{#snippet sidebarChildItem(item: SidebarItem, depth: number)}
	{@const label = childLabel(item)}
	{#if item.kind === 'category'}
		{@const categoryOpen = isCategoryOpen(item.id)}
		<li>
			<button
				class="sidebar-subgroup"
				type="button"
				aria-expanded={categoryOpen}
				onclick={() => toggleCategory(item.id)}
			>
				<CanonicalIcon
					name={categoryOpen ? 'chevron-down' : 'chevron-right'}
					class="sidebar-subgroup__chevron"
				/>
				<span class="sidebar-subgroup__label">
					<TargetLabel text={label} />
				</span>
				<span class="sidebar-subgroup__count">{childCount(item)}</span>
			</button>
			{#if categoryOpen}
				<ul class="sidebar-subsublist">
					{#each item.children ?? [] as nested (nested.id)}
						{@render sidebarChildItem(nested, depth + 1)}
					{/each}
				</ul>
			{/if}
		</li>
	{:else}
		{@const active = isChildActive(item)}
		{@const href = childHref(item)}
		<li>
			<a
				class="sidebar-sublink"
				class:sidebar-sublink--active={active}
				class:sidebar-sublink--all={item.kind === 'all'}
				class:sidebar-sublink--nested={depth > 0}
				{href}
				aria-current={active ? 'page' : undefined}
				title={label}
				onclick={onCloseMobile}
			>
				{#if item.kind === 'target'}
					<TargetLabel text={label} class="sidebar-sublink__target" />
				{:else}
					<span class="sidebar-sublink__label">{label}</span>
				{/if}
			</a>
		</li>
	{/if}
{/snippet}

<header class="l-navigation-bar sidebar-mobile-bar">
	<a class="sidebar-brand" href="/" onclick={onCloseMobile}>
		{brandParts.base}<span>{brandParts.suffix}</span>
	</a>
	<button
		class="sidebar-mobile-button"
		type="button"
		aria-label={t('layout.openSidebar')}
		aria-expanded={mobileOpen}
		aria-controls="main-navigation"
		onclick={onToggleMobile}
	>
		<CanonicalIcon name="menu" />
		<span>{t('layout.navigation')}</span>
	</button>
</header>

{#if mobileOpen}
	<button
		class="nav-backdrop"
		type="button"
		aria-label={t('layout.closeSidebar')}
		onclick={onCloseMobile}
	></button>
{/if}

<nav
	id="main-navigation"
	aria-label={t('layout.navigation')}
	class="l-navigation sidebar {open ? 'is-pinned' : 'is-collapsed'} {mobileOpen
		? 'is-mobile-open'
		: ''}"
>
	<div class="sidebar-inner">
		<div class="sidebar-header">
			<a class="sidebar-brand" href="/" onclick={onCloseMobile}>
				{brandParts.base}<span>{brandParts.suffix}</span>
			</a>
			<button
				class="sidebar-close"
				type="button"
				aria-label={t('layout.closeSidebar')}
				onclick={onCloseMobile}
			>
				<CanonicalIcon name="close" />
			</button>
		</div>

		<ul class="sidebar-list">
			{#each navItems as item (item.id)}
				{@const active = isActive(item.id)}
				{@const label = navLabel(item)}
				<li>
					{#if item.children.length === 0}
						<a
							class="sidebar-link"
							class:sidebar-link--active={active}
							href={item.href}
							aria-current={active ? 'page' : undefined}
							title={label}
							onclick={onCloseMobile}
						>
							<CanonicalIcon name={navIcon(item)} class="sidebar-link__icon" />
							<span class="sidebar-link__label">{label}</span>
						</a>
					{:else}
						<button
							class="sidebar-link sidebar-group"
							class:sidebar-group--active={active}
							type="button"
							aria-label={label}
							aria-expanded={isGroupOpen(item.id) && (open || mobileOpen)}
							aria-controls={`sidebar-group-${item.id}`}
							title={label}
							onclick={() => toggleGroup(item.id)}
						>
							<CanonicalIcon name={navIcon(item)} class="sidebar-link__icon" />
							<span class="sidebar-link__label">{label}</span>
							<CanonicalIcon
								name={isGroupOpen(item.id) ? 'chevron-down' : 'chevron-right'}
								class="sidebar-group__chevron"
							/>
						</button>
						<ul
							id={`sidebar-group-${item.id}`}
							class="sidebar-sublist"
							hidden={!isGroupOpen(item.id)}
						>
							{#each item.children as child (child.id)}
								{@render sidebarChildItem(child, 0)}
							{/each}
						</ul>
					{/if}
				</li>
			{/each}
		</ul>

		<div class="sidebar-footer">
			<div class="sidebar-controls">
				<label class="sidebar-field" title={t('layout.theme')}>
					<svg
						viewBox="0 0 24 24"
						width="16"
						height="16"
						fill="none"
						stroke="currentColor"
						stroke-width="1.7"
						aria-hidden="true"
					>
						<circle cx="12" cy="12" r="9" />
						<path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none" />
					</svg>
					<select
						aria-label={t('layout.theme')}
						value={theme.mode}
						onchange={(event) => theme.set(event.currentTarget.value as ThemeMode)}
					>
						{#each THEME_OPTIONS as option (option.id)}
							<option value={option.id}>{t(option.labelKey)}</option>
						{/each}
					</select>
				</label>
				<label class="sidebar-field" title={t('layout.language')}>
					<svg
						viewBox="0 0 24 24"
						width="16"
						height="16"
						fill="none"
						stroke="currentColor"
						stroke-width="1.7"
						aria-hidden="true"
					>
						<circle cx="12" cy="12" r="9" />
						<path
							d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9Z"
						/>
					</svg>
					<select
						aria-label={t('layout.language')}
						value={i18n.locale}
						onchange={(event) => selectLocale(event.currentTarget.value)}
					>
						{#each LOCALES as option (option.id)}
							<option value={option.id}>{option.label}</option>
						{/each}
					</select>
				</label>
			</div>
			<div class="sidebar-footer__toggle">
				<button
					class="sidebar-collapse"
					type="button"
					aria-label={open ? t('layout.closeSidebar') : t('layout.openSidebar')}
					aria-expanded={open}
					aria-controls="main-navigation"
					title={open ? t('layout.closeSidebar') : t('layout.openSidebar')}
					onclick={onToggle}
				>
					<CanonicalIcon name={open ? 'collapse-side-nav' : 'expand-side-nav'} size={16} />
				</button>
			</div>
		</div>
	</div>
</nav>
