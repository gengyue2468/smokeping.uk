<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		i18n,
		resolveGroupLabel,
		resolveTargetLabel,
		siteConfig,
		smokepingStore,
		stripLabelPrefix,
		targetIdFromPathParam,
		uiThemeLoader
	} from '#lib';

	const targetId = $derived(targetIdFromPathParam(page.params.target ?? ''));
	const target = $derived(targetId ? (smokepingStore.targetById.get(targetId) ?? null) : null);
	const themeBundle = $derived(uiThemeLoader.bundle);
	const TargetView = $derived(themeBundle?.TargetView ?? null);
	const GroupView = $derived(themeBundle?.GroupView ?? null);
	const TargetFallback = $derived(themeBundle?.TargetFallback ?? null);

	const pageHeading = $derived.by(() => {
		const raw = target?.title ?? target?.menu ?? (targetId || 'Targets');
		if (!target || target.sources.length === 0) {
			return resolveGroupLabel(targetId, raw, i18n.locale);
		}
		return stripLabelPrefix(resolveTargetLabel(targetId, raw, i18n.locale));
	});

	$effect(() => {
		if (!targetId) {
			void goto('/', { replace: true });
		}
	});
</script>

<svelte:head>
	<title>{pageHeading} / {siteConfig.title}</title>
</svelte:head>

{#if !targetId || !themeBundle}
	<!-- Redirecting or loading theme bundle -->
{:else if smokepingStore.loadingManifest && !smokepingStore.manifest}
	{#if TargetFallback}
		<TargetFallback mode="loading" />
	{/if}
{:else if target && target.sources.length > 0}
	{#if TargetView}
		<TargetView {targetId} />
	{/if}
{:else if target}
	{#if GroupView}
		<GroupView groupId={targetId} />
	{/if}
{:else if TargetFallback}
	<TargetFallback mode="not-found" {targetId} />
{/if}
