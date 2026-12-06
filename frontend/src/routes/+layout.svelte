<script lang="ts">
	import '@fontsource/ibm-plex-mono/400.css';
	import '@fontsource/ibm-plex-mono/500.css';
	import '@fontsource/ibm-plex-mono/600.css';
	import '@fontsource/ibm-plex-mono/700.css';
	import '@fontsource/ibm-plex-sans/400.css';
	import '@fontsource/ibm-plex-sans/500.css';
	import '@fontsource/ibm-plex-sans/600.css';
	import '@fontsource/ibm-plex-sans/700.css';
	import '@fontsource/ibm-plex-serif/400.css';
	import '@fontsource/ibm-plex-serif/500.css';
	import '@fontsource/ibm-plex-serif/600.css';
	import '@fontsource/ibm-plex-serif/700.css';
	import 'skullet/styles.css';
	import './layout.css';
	import { page } from '$app/state';
	import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill';
	import twemojiFlagsUrl from 'country-flag-emoji-polyfill/dist/TwemojiCountryFlags.woff2?url';
	import faviconLight from '#lib/assets/favicon.ico';
	import faviconDark from '#lib/assets/favicon-dark.ico';
	import ThemePickerDialog from '#lib/components/ThemePickerDialog.svelte';
	import { getThemeBundle } from '#lib/themes/index.js';
	import { i18n, preferences, siteConfig, smokepingStore, theme } from '#lib';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const Shell = $derived(getThemeBundle(preferences.uiTheme).Shell);

	$effect(() => theme.init());
	$effect(() => preferences.init());
	$effect(() => i18n.init());
	$effect(() => {
		polyfillCountryFlagEmojis('Twemoji Country Flags', twemojiFlagsUrl);
	});
	$effect(() => smokepingStore.init());
</script>

<svelte:head>
	<title>{siteConfig.title}</title>
	<link rel="icon" href={faviconLight} media="(prefers-color-scheme: light)" />
	<link rel="icon" href={faviconDark} media="(prefers-color-scheme: dark)" />
</svelte:head>

<Shell>
	{#key page.url.pathname}
		{@render children()}
	{/key}
</Shell>
<ThemePickerDialog />
