<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { parseLabelPrefix } from '#lib';

	interface Props {
		text: string;
		iconClass?: string;
		class?: string;
	}

	let { text, iconClass = 'size-3.5', class: className = '' }: Props = $props();

	const parsed = $derived(parseLabelPrefix(text));
</script>

{#if parsed.icon}
	<span class="inline-flex min-w-0 items-center gap-1.5 {className}">
		<Icon brand={parsed.icon} class="{iconClass} shrink-0" />
		<span class="truncate">{parsed.text}</span>
	</span>
{:else}
	<span class="truncate {className}">{parsed.text}</span>
{/if}
