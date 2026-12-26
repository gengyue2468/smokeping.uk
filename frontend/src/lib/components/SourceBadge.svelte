<script lang="ts">
	import { sourceBadgeStyle } from '#lib/utils/ui.js';

	interface Props {
		label: string;
		color?: string | null;
		class?: string;
	}

	let { label, color = null, class: className = '' }: Props = $props();
</script>

<span class="source-badge {className}" style={sourceBadgeStyle(color)} title={label}>
	{label}
</span>
