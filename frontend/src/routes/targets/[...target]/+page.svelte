<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SkeletonBox } from 'skullet/svelte';
	import { getThemeBundle } from '#lib/themes/index.js';
	import {
		i18n,
		preferences,
		resolveGroupLabel,
		resolveTargetLabel,
		siteConfig,
		smokepingStore,
		stripLabelPrefix,
		t,
		targetIdFromPathParam
	} from '#lib';

	const targetId = $derived(targetIdFromPathParam(page.params.target ?? ''));
	const target = $derived(targetId ? (smokepingStore.targetById.get(targetId) ?? null) : null);
	const themeBundle = $derived(getThemeBundle(preferences.uiTheme));
	const TargetView = $derived(themeBundle.TargetView);
	const GroupView = $derived(themeBundle.GroupView);

	const pageHeading = $derived.by(() => {
		const raw = target?.title ?? target?.menu ?? (targetId || 'Targets');
		if (!target || target.sources.length === 0) {
			return resolveGroupLabel(targetId, raw, i18n.locale);
		}
		return stripLabelPrefix(resolveTargetLabel(targetId, raw, i18n.locale));
	});

	// Empty /targets path redirects home
	$effect(() => {
		if (!targetId) {
			void goto('/', { replace: true });
		}
	});
</script>

<svelte:head>
	<title>{pageHeading} / {siteConfig.title}</title>
</svelte:head>

{#if !targetId}
	<!-- Redirecting to / -->
{:else if smokepingStore.loadingManifest && !smokepingStore.manifest}
	{#if preferences.isLegacy}
		<div class="legacy-panel max-w-2xl px-3 py-6 text-xs text-[var(--legacy-muted)]">
			Loading...
		</div>
	{:else}
		<div class="mx-auto {preferences.containerClass} space-y-5 pb-10">
			<!-- Header skeleton -->
			<div class="flex items-center justify-between gap-2">
				<SkeletonBox width="210px" height="24px" radius="4px" />
				<SkeletonBox width="120px" height="18px" radius="4px" />
			</div>

			<!-- 7-metric strip skeleton -->
			<div
				class="grid grid-cols-2 divide-x divide-y divide-line-subtle overflow-hidden rounded-md border border-line-subtle bg-surface-secondary/35 sm:grid-cols-4 lg:grid-cols-7 lg:divide-y-0"
			>
				{#each [0, 1, 2, 3, 4, 5, 6] as idx (idx)}
					<div class="space-y-2 px-3.5 py-2.5">
						<SkeletonBox width="44px" height="10px" radius="3px" />
						<SkeletonBox width="56px" height="16px" radius="4px" />
					</div>
				{/each}
			</div>

			<!-- Tabs + chart box skeleton -->
			<div class="space-y-3">
				<div class="flex items-center justify-between gap-4 border-b border-line-subtle pb-2">
					<div class="flex items-center gap-2">
						{#each [0, 1, 2, 3] as idx (idx)}
							<SkeletonBox width="68px" height="22px" radius="4px" />
						{/each}
					</div>
					<div class="hidden items-center gap-1.5 sm:flex">
						{#each [0, 1, 2, 3, 4] as idx (idx)}
							<SkeletonBox width="32px" height="22px" radius="4px" />
						{/each}
					</div>
				</div>

				<div class="rounded-md border border-line-subtle bg-surface-secondary/25 p-3">
					<SkeletonBox width="100%" height="340px" radius="4px" />
				</div>
			</div>

			<!-- Properties skeleton -->
			<div
				class="grid grid-cols-1 gap-x-8 gap-y-2.5 border-t border-line-subtle pt-4 sm:grid-cols-2"
			>
				{#each [0, 1, 2, 3, 4, 5] as idx (idx)}
					<div class="flex items-center gap-3">
						<SkeletonBox width="72px" height="12px" radius="3px" />
						<SkeletonBox width="130px" height="12px" radius="3px" />
					</div>
				{/each}
			</div>
		</div>
	{/if}
{:else if target && target.sources.length > 0}
	<TargetView {targetId} />
{:else if target}
	<GroupView groupId={targetId} />
{:else if preferences.isLegacy}
	<div class="legacy-panel max-w-xl p-4 text-xs">
		<p class="font-bold text-[#a94442]">404 — {t('error.targetNotFound')}</p>
		<p class="mt-1.5 text-[var(--legacy-muted)]">
			{t('error.targetMissingPrefix')}
			<code class="font-mono text-[var(--legacy-text)]">{targetId}</code>
		</p>
		<p class="mt-3">
			<a href="/" class="legacy-link font-semibold">[{t('error.backHome')}]</a>
		</p>
	</div>
{:else}
	<div class="mx-auto flex max-w-md flex-col items-center py-20 text-center">
		<p class="text-xs font-medium tracking-widest text-ink-muted uppercase">404</p>
		<h1 class="mt-2 text-base font-semibold text-ink">{t('error.targetNotFound')}</h1>
		<p class="mt-1.5 text-xs text-ink-secondary">
			{t('error.targetMissingPrefix')}
			<code class="rounded bg-surface-tertiary px-1.5 py-0.5 text-ink">{targetId}</code>
		</p>
		<a
			href="/"
			class="mt-5 inline-flex h-7 items-center rounded bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
		>
			{t('error.backHome')}
		</a>
	</div>
{/if}
