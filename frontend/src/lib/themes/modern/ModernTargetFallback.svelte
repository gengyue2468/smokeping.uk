<script lang="ts">
	import { SkeletonBox } from 'skullet/svelte';
	import { preferences, t } from '#lib';

	interface Props {
		mode: 'loading' | 'not-found';
		targetId?: string;
	}

	let { mode, targetId = '' }: Props = $props();
</script>

{#if mode === 'loading'}
	<div class="mx-auto {preferences.containerClass} space-y-5 pb-10">
		<div class="flex items-center justify-between gap-2">
			<SkeletonBox width="210px" height="24px" radius="4px" />
			<SkeletonBox width="120px" height="18px" radius="4px" />
		</div>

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

		<div class="grid grid-cols-1 gap-x-8 gap-y-2.5 border-t border-line-subtle pt-4 sm:grid-cols-2">
			{#each [0, 1, 2, 3, 4, 5] as idx (idx)}
				<div class="flex items-center gap-3">
					<SkeletonBox width="72px" height="12px" radius="3px" />
					<SkeletonBox width="130px" height="12px" radius="3px" />
				</div>
			{/each}
		</div>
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
