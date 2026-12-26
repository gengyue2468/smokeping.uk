<script lang="ts">
	import { page } from '$app/state';
	import ErrorView from '#lib/patterns/error-view/ErrorView.svelte';
	import { siteConfig } from '#lib/config/index.js';
	import { t } from '#lib/stores/i18n.svelte.js';

	const title = $derived(`${page.status} / ${siteConfig.title}`);
	const detail = $derived(t('error.notFoundDetail'));
	const split = $derived(detail.split('{path}'));
	const notFoundPrefix = $derived(split[0] ?? t('error.pathMissingPrefix'));
	const notFoundSuffix = $derived(split[1] ?? '');
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<ErrorView
	status={page.status}
	code={page.error?.code}
	pathname={page.url.pathname}
	message={page.error?.message}
	labels={{
		notFoundTitle: t('error.notFound'),
		genericTitle: t('error.generic'),
		notFoundPrefix,
		notFoundSuffix,
		unexpected: t('error.unexpected'),
		backHome: t('error.backHome')
	}}
/>
