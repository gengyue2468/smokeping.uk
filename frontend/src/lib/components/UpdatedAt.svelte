<script lang="ts">
	import { t } from '#lib/stores/i18n.svelte.js';
	import { smokepingStore } from '#lib/stores/smokeping.svelte.js';
	import { formatHktDateTime, formatHktTime } from '#lib/utils/time.js';

	let { timestamp }: { timestamp?: number | null } = $props();
	const value = $derived(timestamp ?? smokepingStore.lastUpdatedAt);
</script>

{#if value !== null && Number.isFinite(value)}
	<span class="updated-at" title={formatHktDateTime(value, { seconds: true })}>
		{t('layout.updatedAt')}
		{formatHktTime(value)}
	</span>
{/if}
