<script lang="ts">
	import type { Snippet } from 'svelte';

	export type BadgeTone = 'default' | 'accent' | 'ok' | 'warn' | 'error';

	interface Props {
		tone?: BadgeTone;
		class?: string;
		children?: Snippet;
	}

	let { tone = 'default', class: className = '', children }: Props = $props();
</script>

<span class="p-badge tone-{tone} {className}">
	{@render children?.()}
</span>
