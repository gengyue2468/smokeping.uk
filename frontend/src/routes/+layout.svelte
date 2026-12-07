<script lang="ts">
	import '@fontsource/ibm-plex-mono/400.css';
	import '@fontsource/ibm-plex-mono/500.css';
	import '@fontsource/ibm-plex-mono/600.css';
	import '@fontsource/ibm-plex-mono/700.css';
	import 'skullet/styles.css';
	import './layout.css';
	import type { Component } from 'svelte';
	import { page } from '$app/state';
	import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill';
	import twemojiFlagsUrl from 'country-flag-emoji-polyfill/dist/TwemojiCountryFlags.woff2?url';
	import faviconLight from '#lib/assets/favicon.ico';
	import faviconDark from '#lib/assets/favicon-dark.ico';
	import { i18n, preferences, siteConfig, smokepingStore, theme, uiThemeLoader } from '#lib';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const Shell = $derived(uiThemeLoader.bundle?.Shell ?? null);
	let ThemePicker = $state<Component | null>(null);

	$effect(() => theme.init());
	$effect(() => preferences.init());
	$effect(() => i18n.init());
	$effect(() => {
		void uiThemeLoader.ensure(preferences.uiTheme);
	});
	$effect(() => {
		if (!preferences.uiThemeChosen && !ThemePicker) {
			void import('#lib/components/ThemePickerDialog.svelte').then((m) => {
				ThemePicker = m.default;
			});
		}
	});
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

{#if Shell}
	<Shell>
		{#key page.url.pathname}
			{@render children()}
		{/key}
	</Shell>
{/if}
{#if !preferences.uiThemeChosen && ThemePicker}
	<ThemePicker />
{/if}
