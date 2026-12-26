<script lang="ts">
	import type { Snippet } from 'svelte';
	import CanonicalIcon from '#lib/ui/icon/CanonicalIcon.svelte';

	export interface ErrorViewLabels {
		notFoundTitle?: string;
		genericTitle?: string;
		notFoundPrefix?: string;
		notFoundSuffix?: string;
		unexpected?: string;
		backHome?: string;
	}

	interface Props {
		status?: number;
		code?: string;
		pathname?: string;
		message?: string;
		homeHref?: string;
		labels?: ErrorViewLabels;
		actions?: Snippet;
	}

	let {
		status = 404,
		code,
		pathname = '',
		message,
		homeHref = '/',
		labels,
		actions
	}: Props = $props();

	const isNotFound = $derived(status === 404);
	const errorLabel = $derived(
		code && code !== `HTTP ${status}` && code !== String(status)
			? `${status} / ${code}`
			: `HTTP ${status}`
	);
</script>

<div class="dashboard">
	<section class="dashboard-card error-card" aria-labelledby="error-title">
		<div class="error-card__heading">
			<CanonicalIcon name={isNotFound ? 'information' : 'error-fill'} size={24} />
			<h1 id="error-title">
				{isNotFound
					? (labels?.notFoundTitle ?? 'Page not found')
					: (labels?.genericTitle ?? 'Something went wrong')}
			</h1>
		</div>
		<p class="error-card__code">{errorLabel}</p>

		{#if isNotFound && pathname}
			<p class="error-card__message">
				{labels?.notFoundPrefix ?? 'The page '}
				<code>{pathname}</code>
				{labels?.notFoundSuffix ?? ' could not be found.'}
			</p>
		{:else}
			<p class="error-card__message">
				{message ?? labels?.unexpected ?? 'An unexpected error occurred.'}
			</p>
		{/if}

		<div class="error-card__actions">
			{#if actions}
				{@render actions()}
			{:else}
				<a class="p-button" href={homeHref}>{labels?.backHome ?? 'Back to Home'}</a>
			{/if}
		</div>
	</section>
</div>
