<script lang="ts">
	import BrandIcon from './BrandIcon.svelte';
	import { parseLabelPrefix } from '#lib/config/index.js';

	interface Props {
		text: string;
		class?: string;
		truncate?: boolean;
	}

	let { text, class: className = '', truncate = true }: Props = $props();

	const parsed = $derived(parseLabelPrefix(text));
</script>

{#if parsed.icon}
	<span
		class="target-label target-label--brand {className}"
		title={truncate ? parsed.text : undefined}
	>
		<BrandIcon id={parsed.icon} class="target-label__icon" />
		<span class="target-label__text {truncate ? 'target-label--truncate' : ''}">
			{parsed.text}
		</span>
	</span>
{:else}
	<span
		class="target-label {truncate ? 'target-label--truncate' : ''} {className}"
		title={truncate ? parsed.text : undefined}
	>
		{parsed.text}
	</span>
{/if}
