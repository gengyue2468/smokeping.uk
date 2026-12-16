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
		const path = typeof window !== 'undefined' ? window.location.pathname : '/';
		const preload =
			path === '/' && preferences.uiTheme !== 'modern'
				? 'Home'
				: path.startsWith('/charts/')
					? 'ChartView'
					: undefined;
		void uiThemeLoader.ensure(preferences.uiTheme, preload);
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
{:else if uiThemeLoader.error}
	<div class="flex min-h-svh flex-col items-center justify-center gap-3 bg-surface p-6 text-ink">
		<p class="text-xs text-status-error">{uiThemeLoader.error}</p>
		<button
			type="button"
			onclick={() => void uiThemeLoader.retry()}
			class="rounded border border-line px-3 py-1 text-xs hover:bg-surface-hover"
		>
			Retry
		</button>
	</div>
{/if}
{#if !preferences.uiThemeChosen && ThemePicker}
	<ThemePicker />
{/if}
