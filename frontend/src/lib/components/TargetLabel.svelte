<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { parseLabelPrefix } from '#lib';

	interface Props {
		text: string;
		iconClass?: string;
		class?: string;
		truncate?: boolean;
	}

	let { text, iconClass = 'size-3.5', class: className = '', truncate = true }: Props = $props();

	const parsed = $derived(parseLabelPrefix(text));
</script>

{#if parsed.icon}
	<span
		class="inline-flex items-center gap-1.5 {truncate
			? 'min-w-0'
			: 'whitespace-nowrap'} {className}"
	>
		<Icon brand={parsed.icon} class="{iconClass} shrink-0" />
		<span class={truncate ? 'truncate' : 'whitespace-nowrap'}>{parsed.text}</span>
	</span>
{:else}
	<span class="{truncate ? 'truncate' : 'whitespace-nowrap'} {className}">{parsed.text}</span>
{/if}
