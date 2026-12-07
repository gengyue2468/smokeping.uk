<script lang="ts">
	import { page } from '$app/state';
	import { getThemeBundle } from '#lib/themes/index.js';
	import { preferences, siteConfig } from '#lib';

	const ErrorView = $derived(getThemeBundle(preferences.uiTheme).ErrorView);
</script>

<svelte:head>
	<title>{page.status} / {siteConfig.title}</title>
</svelte:head>

<ErrorView status={page.status} pathname={page.url.pathname} message={page.error?.message} />
