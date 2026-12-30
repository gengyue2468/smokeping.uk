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
	const currentPath = $derived(`${page.url.pathname}${page.url.search}${page.url.hash}`);
</script>

<svelte:head>
	<title>{page.status} / {siteConfig.title}</title>
</svelte:head>

<div class="center error-page">
	<div class="pagehead">
		<div class="pagehead-title">
			<h1 id="error-title">{isNotFound ? t('error.notFound') : t('error.generic')}</h1>
			<span class="tone-error mono">{errorLabel}</span>
		</div>
	</div>

	<div class="errorbox error-page__alert" role="alert">
		<p class="error-page__message">
			{#if isNotFound && page.url.pathname}
				{notFoundParts[0] ?? ''}<code>{page.url.pathname}</code>{notFoundParts[1] ?? ''}
			{:else}
				{page.error?.message ?? t('error.unexpected')}
			{/if}
		</p>
		{#if !isNotFound && page.url.pathname}
			<p class="error-page__path meta"><code>{currentPath}</code></p>
		{/if}
	</div>

	<div class="error-page__actions">
		{#if !isNotFound}
			<button type="button" onclick={() => window.location.reload()}>{t('common.retry')}</button>
		{/if}
		<a class="btn" href="/">{t('error.backHome')}</a>
		<a class="btn" href="/charts">{t('sidebar.navChart')}</a>
	</div>
</div>
