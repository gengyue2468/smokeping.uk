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

<div class="page" aria-busy={mode === 'loading' ? 'true' : undefined}>
	{#if targetId || mode === 'loading'}
		<div class="detail-header">
			<div class="detail-header__main">
				{#if targetId}
					<h1 class="detail-header__name">
						<TargetLabel text={targetId} truncate={false} />
					</h1>
				{/if}
			</div>
			<UpdatedAt />
		</div>
	{/if}

	{#if mode === 'loading'}
		<div class="dashboard-loading">
			<LoadingIndicator label={t('sidebar.loadingServers')} />
		</div>
	{:else}
		<div class="card">
			<div class="empty-state">
				<p>{t('error.targetNotFound')} <span class="font-mono">{targetId}</span></p>
				<a href="/" class="p-button is-small">{t('error.backHome')}</a>
			</div>
		</div>
	{/if}
</div>
