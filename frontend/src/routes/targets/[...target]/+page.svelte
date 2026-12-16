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
	const TargetView = $derived(uiThemeLoader.getView('TargetView'));
	const GroupView = $derived(uiThemeLoader.getView('GroupView'));
	const TargetFallback = $derived(uiThemeLoader.getView('TargetFallback'));

	const neededView = $derived<'TargetView' | 'GroupView' | 'TargetFallback' | null>(
		!targetId
			? null
			: smokepingStore.loadingManifest && !smokepingStore.manifest
				? 'TargetFallback'
				: target && target.sources.length > 0
					? 'TargetView'
					: target
						? 'GroupView'
						: 'TargetFallback'
	);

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

	$effect(() => {
		const themeId = themeBundle?.id;
		if (themeId && neededView) {
			void uiThemeLoader.ensureView(neededView, themeId);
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
