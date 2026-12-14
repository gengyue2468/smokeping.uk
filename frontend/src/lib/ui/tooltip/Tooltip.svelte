<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Tooltip as BitsTooltip } from 'bits-ui';
	import { animate } from 'motion';
	import { EASE_OUT_EXPO } from '../../utils/motion.js';

	type Side = 'top' | 'right' | 'bottom' | 'left';

	interface Props {
		text: string;
		side?: Side;
		sideOffset?: number;
		disabled?: boolean;
		trigger?: Snippet<[{ props: Record<string, unknown> }]>;
		children?: Snippet;
	}

	let { text, side = 'top', sideOffset = 6, disabled = false, trigger, children }: Props = $props();

	function tooltipMotion(node: HTMLElement, currentSide: Side) {
		const offset = {
			top: { x: 0, y: 4 },
			bottom: { x: 0, y: -4 },
			left: { x: 4, y: 0 },
			right: { x: -4, y: 0 }
		}[currentSide];

		const controls = animate(
			node,
			{
				opacity: [0, 1],
				scale: [0.96, 1],
				x: [offset.x, 0],
				y: [offset.y, 0]
			},
			{ duration: 0.14, ease: EASE_OUT_EXPO }
		);

		return {
			destroy() {
				controls.stop();
			}
		};
	}
</script>

<BitsTooltip.Root {disabled}>
	{#if trigger}
		<BitsTooltip.Trigger>
			{#snippet child({ props })}
				{@render trigger({ props })}
			{/snippet}
		</BitsTooltip.Trigger>
	{:else}
		<BitsTooltip.Trigger>
			{@render children?.()}
		</BitsTooltip.Trigger>
	{/if}

	<BitsTooltip.Portal>
		<BitsTooltip.Content {side} {sideOffset} class="z-[80]">
			<div
				use:tooltipMotion={side}
				class="rounded border border-line bg-surface-elevated px-2 py-1 text-xs text-ink shadow-sm"
			>
				{text}
			</div>
		</BitsTooltip.Content>
	</BitsTooltip.Portal>
</BitsTooltip.Root>
