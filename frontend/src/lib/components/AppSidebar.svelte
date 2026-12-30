<script lang="ts">
	import { page } from '$app/state';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import { i18n, t } from '#lib';
	import {
		resolveChartLabel,
		resolveGroupLabel,
		resolveNavDisplay,
		resolveTargetLabel
	} from '#lib/config/index.js';
	import {
		itemHref,
		resolveNavIdFromPathname,
		type NavId,
		type NavItem,
		type SidebarItem
	} from '#lib/utils/navigation.js';
	import { smokepingStore } from '#lib/stores/smokeping.svelte.js';

	const navItems = $derived(smokepingStore.navItems);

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

	function isChildActive(item: SidebarItem): boolean {
		const current = normalizePath(page.url.pathname);
		const target = normalizePath(itemHref(item).split('?')[0] ?? '/');
		return current === target;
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

	function navLabel(item: NavItem): string {
		return resolveNavDisplay(item, i18n.locale).label;
	}
</script>

{#snippet sidebarChildItem(item: SidebarItem)}
	{@const label = childLabel(item)}
	{#if item.kind === 'category'}
		<li>
			<details open>
				<summary><TargetLabel text={label} /></summary>
				<ul>
					{#each item.children ?? [] as nested (nested.id)}
						{@render sidebarChildItem(nested)}
					{/each}
				</ul>
			</details>
		</li>
	{:else}
		{@const active = isChildActive(item)}
		{@const href = itemHref(item)}
		<li>
			<a {href} class:current={active} aria-current={active ? 'page' : undefined} title={label}>
				{#if item.kind === 'target'}
					<TargetLabel text={label} />
				{:else}
					{label}
				{/if}
			</a>
		</li>
	{/if}
{/snippet}

<nav class="leftnav" aria-label={t('layout.navigation')}>
	<ul class="menu">
		{#each navItems as item (item.id)}
			{@const active = isActive(item.id)}
			{@const label = navLabel(item)}
			<li>
				{#if item.children.length === 0}
					<a
						href={item.href}
						class:current={active}
						aria-current={active ? 'page' : undefined}
						title={label}
					>
						{label}
					</a>
				{:else}
					<span class="group-title">{label}</span>
					<ul>
						{#each item.children as child (child.id)}
							{@render sidebarChildItem(child)}
						{/each}
					</ul>
				{/if}
			</li>
		{/each}
	</ul>
</nav>
