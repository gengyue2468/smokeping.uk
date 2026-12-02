<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SkeletonBox } from 'skullet/svelte';
	import GroupView from '#lib/components/GroupView.svelte';
	import TargetView from '#lib/components/TargetView.svelte';
	import { smokepingStore, stripLabelPrefix, t, targetIdFromPathParam } from '#lib';

	const targetId = $derived(targetIdFromPathParam(page.params.target ?? ''));
	const target = $derived(targetId ? (smokepingStore.targetById.get(targetId) ?? null) : null);

	// Empty /targets path redirects home
	$effect(() => {
		if (!targetId) {
			void goto('/', { replace: true });
		}
	});
</script>

<svelte:head>
	<title>{stripLabelPrefix(target?.title ?? target?.menu ?? (targetId || 'Targets'))} / smokeping.uk</title>
</svelte:head>

{#if !targetId}
	<!-- Redirecting to / -->
{:else if smokepingStore.loadingManifest && !smokepingStore.manifest}
	<div class="mx-auto max-w-5xl space-y-5">
		<SkeletonBox width="180px" height="24px" radius="4px" />
		<SkeletonBox width="100%" height="64px" radius="6px" />
		<SkeletonBox width="100%" height="360px" radius="6px" />
	</div>
{:else if target && target.sources.length > 0}
	<TargetView {targetId} />
{:else if target}
	<GroupView groupId={targetId} />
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
