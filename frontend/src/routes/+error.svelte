<script lang="ts">
	import { page } from '$app/state';
	import { siteConfig, uiThemeLoader } from '#lib';

	const ErrorView = $derived(uiThemeLoader.getView('ErrorView'));

	$effect(() => {
		const themeId = uiThemeLoader.bundle?.id;
		if (themeId) void uiThemeLoader.ensureView('ErrorView', themeId);
	});
</script>

<svelte:head>
	<title>{page.status} / {siteConfig.title}</title>
</svelte:head>

{#if ErrorView}
	<ErrorView status={page.status} pathname={page.url.pathname} message={page.error?.message} />
{/if}
