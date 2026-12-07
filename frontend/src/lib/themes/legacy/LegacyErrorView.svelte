<script lang="ts">
	import { t } from '#lib';

	interface Props {
		status: number;
		pathname: string;
		message?: string;
	}

	let { status, pathname, message }: Props = $props();
</script>

<div class="legacy-panel max-w-xl p-4 text-xs">
	<p class="font-bold text-[#a94442]">
		{status} — {status === 404 ? t('error.notFound') : t('error.generic')}
	</p>
	<p class="mt-1.5 text-[var(--legacy-muted)]">
		{#if status === 404}
			{t('error.pathMissingPrefix')}
			<code class="font-mono text-[var(--legacy-text)]">{pathname}</code>
			{t('error.pathMissingSuffix')}
		{:else}
			{message ?? t('error.unexpected')}
		{/if}
	</p>
	<p class="mt-3">
		<a href="/" class="legacy-link font-semibold">[{t('error.backHome')}]</a>
	</p>
</div>
