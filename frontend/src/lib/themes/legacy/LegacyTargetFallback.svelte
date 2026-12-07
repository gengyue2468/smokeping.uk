<script lang="ts">
	import { t } from '#lib';

	interface Props {
		mode: 'loading' | 'not-found';
		targetId?: string;
	}

	let { mode, targetId = '' }: Props = $props();
</script>

{#if mode === 'loading'}
	<div class="legacy-panel max-w-2xl px-3 py-6 text-xs text-[var(--legacy-muted)]">Loading...</div>
{:else}
	<div class="legacy-panel max-w-xl p-4 text-xs">
		<p class="font-bold text-[#a94442]">404 — {t('error.targetNotFound')}</p>
		<p class="mt-1.5 text-[var(--legacy-muted)]">
			{t('error.targetMissingPrefix')}
			<code class="font-mono text-[var(--legacy-text)]">{targetId}</code>
		</p>
		<p class="mt-3">
			<a href="/" class="legacy-link font-semibold">[{t('error.backHome')}]</a>
		</p>
	</div>
{/if}
