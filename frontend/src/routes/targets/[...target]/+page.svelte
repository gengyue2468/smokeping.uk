<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import TargetFallback from '#lib/components/TargetFallback.svelte';
	import GroupView from '#lib/views/GroupView.svelte';
	import TargetView from '#lib/views/TargetView.svelte';
	import {
		i18n,
		resolveGroupLabel,
		resolveTargetLabel,
		siteConfig,
		smokepingStore,
		targetIdFromPathParam
	} from '#lib';

	const targetId = $derived(targetIdFromPathParam(page.params.target ?? ''));
	const target = $derived(targetId ? (smokepingStore.targetById.get(targetId) ?? null) : null);

	const isTarget = $derived(Boolean(target && target.sources.length > 0));
	const isGroup = $derived(Boolean(target && target.sources.length === 0));
	const isLoadingManifest = $derived(smokepingStore.loadingManifest && !smokepingStore.manifest);

	const title = $derived.by(() => {
		if (!targetId) return siteConfig.title;
		if (isTarget) {
			return `${resolveTargetLabel(targetId, target?.title ?? targetId, i18n.locale)} / ${siteConfig.title}`;
		}
		if (isGroup) {
			return `${resolveGroupLabel(targetId, target?.title ?? target?.menu ?? targetId, i18n.locale)} / ${siteConfig.title}`;
		}
		return siteConfig.title;
	});

	$effect(() => {
		if (!targetId) {
			void goto('/', { replace: true });
		}
	});
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

{#if !targetId}
	<TargetFallback mode="loading" {targetId} />
{:else if isLoadingManifest}
	<TargetFallback mode="loading" {targetId} />
{:else if isTarget}
	<TargetView {targetId} />
{:else if isGroup}
	<GroupView groupId={targetId} />
{:else}
	<TargetFallback mode="not-found" {targetId} />
{/if}
