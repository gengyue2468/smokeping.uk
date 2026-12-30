<script lang="ts">
	import type { TabItem } from './tabs.js';

	interface Props {
		items: TabItem[];
		value: string;
		onChange: (id: string) => void;
		ariaLabel?: string;
	}

	let { items, value, onChange, ariaLabel = 'Tabs' }: Props = $props();
</script>

<div class="tabs" role="tablist" aria-label={ariaLabel}>
	{#each items as item (item.id)}
		<button
			type="button"
			role="tab"
			class:active={value === item.id}
			aria-selected={value === item.id}
			onclick={() => onChange(item.id)}
		>
			{item.label}{#if item.count !== undefined}<span class="tabs-count">{item.count}</span>{/if}
		</button>
	{/each}
</div>
