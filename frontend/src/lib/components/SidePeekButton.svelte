<script lang="ts">
	import BaseSidePeekButton from '#lib/ui/side-peek/SidePeekButton.svelte';
	import { sidePeek, t } from '#lib';

	interface Props {
		targetId: string;
		source?: string | null;
		revealOnGroupHover?: boolean;
		class?: string;
	}

	let {
		targetId,
		source = null,
		revealOnGroupHover = true,
		class: className = ''
	}: Props = $props();
</script>

<BaseSidePeekButton
	onclick={() => sidePeek.openTarget(targetId, source)}
	reveal={revealOnGroupHover}
	label={t('common.open')}
	tooltip={t('common.openInSidePeek')}
	class={className}
/>
