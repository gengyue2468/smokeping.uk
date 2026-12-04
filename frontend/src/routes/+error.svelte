<script lang="ts">
	import { page } from '$app/state';
	import { siteConfig, t } from '#lib';
</script>

<svelte:head>
	<title>{page.status} / {siteConfig.title}</title>
</svelte:head>

<div class="mx-auto flex max-w-md flex-col items-center py-20 text-center">
	<p class="text-xs font-medium tracking-widest text-ink-muted uppercase">{page.status}</p>
	<h1 class="mt-2 text-base font-semibold text-ink">
		{page.status === 404 ? t('error.notFound') : t('error.generic')}
	</h1>
	<p class="mt-1.5 text-xs text-ink-secondary">
		{#if page.status === 404}
			{t('error.pathMissingPrefix')}
			<code class="rounded bg-surface-tertiary px-1.5 py-0.5 text-ink">{page.url.pathname}</code>
			{t('error.pathMissingSuffix')}
		{:else}
			{page.error?.message ?? t('error.unexpected')}
		{/if}
	</p>
	<a
		href="/"
		class="mt-5 inline-flex h-7 items-center rounded bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
	>
		{t('error.backHome')}
	</a>
</div>
