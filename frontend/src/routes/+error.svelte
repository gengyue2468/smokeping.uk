<script lang="ts">
	import { page } from '$app/state';
	import { siteConfig, t } from '#lib';

	const isNotFound = $derived(page.status === 404);
	const notFoundParts = $derived(t('error.notFoundDetail').split('{path}'));
	const errorLabel = $derived(
		page.error?.code &&
			page.error.code !== `HTTP ${page.status}` &&
			page.error.code !== String(page.status)
			? `${page.status} / ${page.error.code}`
			: `HTTP ${page.status}`
	);
</script>

<svelte:head>
	<title>{page.status} / {siteConfig.title}</title>
</svelte:head>

<div class="center error-view">
	<div class="box">
		<h1 id="error-title">{isNotFound ? t('error.notFound') : t('error.generic')}</h1>
		<p class="meta">{errorLabel}</p>
		{#if isNotFound && page.url.pathname}
			<p>{notFoundParts[0] ?? ''}<code>{page.url.pathname}</code>{notFoundParts[1] ?? ''}</p>
		{:else}
			<p>{page.error?.message ?? t('error.unexpected')}</p>
		{/if}
		<div class="error-view__actions">
			<a class="btn" href="/">{t('error.backHome')}</a>
		</div>
	</div>
</div>
