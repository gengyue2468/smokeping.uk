<script lang="ts">
	import { toast } from '#lib/stores/toast.svelte.js';

	interface Props {
		dismissLabel?: string;
	}

	let { dismissLabel = 'Dismiss' }: Props = $props();
</script>

{#if toast.items.length > 0}
	<div class="toaster" aria-label="Notifications">
		{#each toast.items as item (item.id)}
			<div role={item.tone === 'error' ? 'alert' : 'status'} class="toast toast--{item.tone}">
				<span class="toast__message">{item.message}</span>
				<button
					type="button"
					onclick={() => toast.dismiss(item.id)}
					aria-label={dismissLabel}
					class="toast__dismiss"
				>
					x
				</button>
			</div>
		{/each}
	</div>
{/if}
