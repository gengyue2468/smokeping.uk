<script lang="ts">
	import ErrorView from '#lib/patterns/error-view/ErrorView.svelte';
	import { t } from '#lib';

	interface Props {
		status: number;
		pathname: string;
		message?: string;
	}

	let { status, pathname, message }: Props = $props();
</script>

<ErrorView
	{status}
	{pathname}
	{message}
	labels={{
		notFoundTitle: t('error.notFound'),
		genericTitle: t('error.generic'),
		notFoundPrefix: t('error.pathMissingPrefix'),
		notFoundSuffix: t('error.pathMissingSuffix'),
		unexpected: t('error.unexpected'),
		backHome: t('error.backHome')
	}}
/>
