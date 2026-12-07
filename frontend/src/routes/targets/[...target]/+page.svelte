<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { getThemeBundle } from '#lib/themes/index.js';
	import {
		i18n,
		preferences,
		resolveGroupLabel,
		resolveTargetLabel,
		siteConfig,
		smokepingStore,
		stripLabelPrefix,
		targetIdFromPathParam
	} from '#lib';

	const targetId = $derived(targetIdFromPathParam(page.params.target ?? ''));
	const target = $derived(targetId ? (smokepingStore.targetById.get(targetId) ?? null) : null);
	const themeBundle = $derived(getThemeBundle(preferences.uiTheme));
	const TargetView = $derived(themeBundle.TargetView);
	const GroupView = $derived(themeBundle.GroupView);
	const TargetFallback = $derived(themeBundle.TargetFallback);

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

{#if !targetId}
	<!-- Redirecting to / -->
{:else if smokepingStore.loadingManifest && !smokepingStore.manifest}
	<TargetFallback mode="loading" />
{:else if target && target.sources.length > 0}
	<TargetView {targetId} />
{:else if target}
	<GroupView groupId={targetId} />
{:else}
	<TargetFallback mode="not-found" {targetId} />
{/if}
