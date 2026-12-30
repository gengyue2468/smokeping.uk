<script lang="ts">
	import '../lib/styles/styles.scss';
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import AppSidebar from '#lib/components/AppSidebar.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import Toaster from '#lib/components/Toaster.svelte';
	import {
		appState,
		formatError,
		i18n,
		isCancelError,
		LOCALES,
		siteConfig,
		smokepingStore,
		t,
		theme,
		toast
	} from '#lib';
	import type { ThemeMode } from '#lib/stores/store.svelte.js';

	let { children }: { children: Snippet } = $props();

	const themeOptions: Array<{
		id: ThemeMode;
		labelKey: 'layout.themeAuto' | 'layout.themeLight' | 'layout.themeDark';
	}> = [
		{ id: 'system', labelKey: 'layout.themeAuto' },
		{ id: 'light', labelKey: 'layout.themeLight' },
		{ id: 'dark', labelKey: 'layout.themeDark' }
	];

	function needsCountryFlagPolyfill(): boolean {
		if (typeof document === 'undefined') return false;
		try {
			const canvas = document.createElement('canvas');
			canvas.width = 24;
			canvas.height = 18;
			const ctx = canvas.getContext('2d', { willReadFrequently: true });
			if (!ctx) return false;
			ctx.font = '16px sans-serif';
			ctx.fillText('\uD83C\uDDFA\uD83C\uDDF8', 0, 15);
			const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
			for (let i = 0; i < data.length; i += 4) {
				if (data[i + 3] > 0 && (data[i] !== data[i + 1] || data[i] !== data[i + 2])) {
					return false;
				}
			}
			return true;
		} catch {
			return false;
		}
	}

	$effect(() => theme.init());
	$effect(() => i18n.init());
	$effect(() => smokepingStore.init());
	$effect(() => {
		const onUnhandledRejection = (event: PromiseRejectionEvent) => {
			if (isCancelError(event.reason)) return;
			toast.error(formatError(event.reason, 'Unhandled async error'));
		};
		const onWindowError = (event: ErrorEvent) => {
			if (!event.error && !event.message) return;
			toast.error(formatError(event.error ?? new Error(event.message), 'Runtime error'));
		};
		window.addEventListener('unhandledrejection', onUnhandledRejection);
		window.addEventListener('error', onWindowError);
		return () => {
			window.removeEventListener('unhandledrejection', onUnhandledRejection);
			window.removeEventListener('error', onWindowError);
		};
	});
	$effect(() => {
		if (!needsCountryFlagPolyfill()) return;
		void Promise.all([
			import('country-flag-emoji-polyfill'),
			import('country-flag-emoji-polyfill/dist/TwemojiCountryFlags.woff2?url')
		]).then(([{ polyfillCountryFlagEmojis }, { default: twemojiFlagsUrl }]) => {
			polyfillCountryFlagEmojis('Twemoji Country Flags', twemojiFlagsUrl);
		});
	});

	afterNavigate(({ from, to }) => {
		if (to?.url.hash || (from && from.url.pathname === to?.url.pathname)) return;
		window.scrollTo(0, 0);
	});

	function isTypingTarget(target: EventTarget | null): boolean {
		if (!(target instanceof HTMLElement)) return false;
		const tag = target.tagName;
		return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
	}

	function handleGlobalKeydown(event: KeyboardEvent) {
		if (
			event.key.toLowerCase() === 'r' &&
			!event.ctrlKey &&
			!event.metaKey &&
			!event.altKey &&
			!isTypingTarget(event.target)
		) {
			event.preventDefault();
			smokepingStore.retry();
		}
	}
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<svelte:head>
	<title>{siteConfig.title}</title>
	<meta name="description" content={siteConfig.description} />
</svelte:head>

<div class="site">
	<a class="skip-link" href="#main-content">{t('layout.skipToContent')}</a>
	<header class="site-header">
		<a class="brand" href="/" aria-label={siteConfig.title}>
			<img
				src="/brand.webp"
				alt={siteConfig.title}
				width="2172"
				height="724"
				fetchpriority="high"
				decoding="async"
			/>
		</a>
		<div class="site-tools">
			<select
				aria-label={t('layout.theme')}
				title={t('layout.theme')}
				value={appState.state.theme}
				onchange={(event) => theme.set(event.currentTarget.value as ThemeMode)}
			>
				{#each themeOptions as option (option.id)}
					<option value={option.id}>{t(option.labelKey)}</option>
				{/each}
			</select>
			<select
				aria-label={t('layout.language')}
				title={t('layout.language')}
				value={appState.state.locale}
				onchange={(event) => i18n.set(event.currentTarget.value as (typeof LOCALES)[number]['id'])}
			>
				{#each LOCALES as option (option.id)}
					<option value={option.id}>{option.label}</option>
				{/each}
			</select>
		</div>
	</header>

	{#if smokepingStore.errorMessage && (smokepingStore.manifest !== null || page.url.pathname !== '/')}
		<div role="alert" class="colorbox">
			{#if smokepingStore.errorCode}<code>{smokepingStore.errorCode}</code>{/if}
			{smokepingStore.errorMessage}
			<button type="button" onclick={() => smokepingStore.retry()}>{t('common.retry')}</button>
		</div>
	{/if}

	<div class="shell">
		<AppSidebar />
		<div id="main-content" class="maincols" tabindex="-1">
			{@render children()}
		</div>
	</div>

	<Footer />
	<Toaster dismissLabel={t('common.dismiss')} />
</div>
