<script lang="ts">
	import LoadingIndicator from './LoadingIndicator.svelte';
	import TargetLabel from './TargetLabel.svelte';
	import UpdatedAt from './UpdatedAt.svelte';
	import { t } from '#lib/stores/i18n.svelte.js';

	interface Props {
		mode: 'loading' | 'not-found';
		targetId?: string;
	}

	let { mode, targetId = '' }: Props = $props();
</script>

<div class="center" aria-busy={mode === 'loading' ? 'true' : undefined}>
	{#if targetId || mode === 'loading'}
		<div class="pagehead">
			<div class="pagehead-title">
				{#if targetId}
					<h1><TargetLabel text={targetId} truncate={false} /></h1>
				{/if}
			</div>
			<UpdatedAt />
		</div>
	{/if}

	{#if mode === 'loading'}
		<LoadingIndicator label={t('sidebar.loadingServers')} />
	{:else}
		<div class="errorbox">
			{t('error.targetNotFound')} <code>{targetId}</code>
			<a class="btn" href="/">{t('error.backHome')}</a>
		</div>
	{/if}
</div>
