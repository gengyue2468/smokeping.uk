<script lang="ts">
	import '../lib/styles/styles.scss';
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import faviconLight from '#lib/assets/favicon.ico';
	import faviconDark from '#lib/assets/favicon-dark.ico';
	import AppSidebar from '#lib/components/AppSidebar.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import {
		appState,
		appStore,
		formatError,
		i18n,
		isCancelError,
		siteConfig,
		smokepingStore,
		t,
		theme,
		toast
	} from '#lib';
	import Toaster from '#lib/ui/toaster/Toaster.svelte';

	let { children }: { children: Snippet } = $props();

	let lastPathname = page.url.pathname;
	let mobileOpen = $state(false);
	let mainEl = $state<HTMLElement | null>(null);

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
		if (mainEl) mainEl.scrollTop = 0;
	});

	$effect(() => {
		const current = page.url.pathname;
		if (current !== lastPathname) {
			lastPathname = current;
			mobileOpen = false;
		}
	});

	function isTypingTarget(target: EventTarget | null): boolean {
		if (!(target instanceof HTMLElement)) return false;
		const tag = target.tagName;
		return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
	}

	function handleGlobalKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && mobileOpen) {
			mobileOpen = false;
			return;
		}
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
	<link rel="icon" href={faviconLight} media="(prefers-color-scheme: light)" />
	<link rel="icon" href={faviconDark} media="(prefers-color-scheme: dark)" />
</svelte:head>

<div class="l-application">
	<a href="#main-content" class="skip-link">{t('layout.skipToContent')}</a>

	<AppSidebar
		open={appState.state.sidebarOpen}
		{mobileOpen}
		onCloseMobile={() => (mobileOpen = false)}
		onToggleMobile={() => (mobileOpen = !mobileOpen)}
		onToggle={() => appStore.getState().toggleSidebarOpen()}
	/>

	<main id="main-content" tabindex="-1" class="l-main" bind:this={mainEl}>
		<div class="p-panel">
			<div class="p-panel__content">
				{#if smokepingStore.errorMessage && (smokepingStore.manifest !== null || page.url.pathname !== '/')}
					<div role="alert" class="error-banner">
						<div class="error-banner__main">
							{#if smokepingStore.errorCode}
								<code class="error-banner__code">{smokepingStore.errorCode}</code>
							{/if}
							<span class="error-banner__message">{smokepingStore.errorMessage}</span>
						</div>
						<button type="button" class="p-button is-small" onclick={() => smokepingStore.retry()}>
							{t('common.retry')}
						</button>
					</div>
				{/if}

				<div class="panel-body">
					{@render children()}
				</div>
			</div>
		</div>
	</main>

	<Footer />

	<Toaster dismissLabel={t('common.dismiss')} />
</div>
