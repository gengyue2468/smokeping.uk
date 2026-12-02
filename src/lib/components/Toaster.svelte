<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import { Check, Cross2, ExclamationTriangle, InfoCircled } from 'svelte-radix';
	import { toast } from '#lib';

	function easeOutExpo(t: number): number {
		return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
	}

	function toastTransition(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		const duration = params.duration ?? 180;
		return {
			duration,
			easing: easeOutExpo,
			css: (t) =>
				`opacity: ${t}; transform: translateY(${(1 - t) * 8}px) scale(${0.97 + 0.03 * t});`
		};
	}
</script>

<div
	aria-live="polite"
	aria-atomic="false"
	class="pointer-events-none fixed right-4 bottom-4 z-[60] flex flex-col items-end gap-1.5"
>
	{#each toast.items as item (item.id)}
		<div
			in:toastTransition={{ duration: 180 }}
			out:toastTransition={{ duration: 140 }}
			role="status"
			class="pointer-events-auto flex max-w-xs items-center gap-2 rounded border border-line bg-surface-elevated py-1.5 pr-1.5 pl-2.5 text-xs text-ink"
			style="box-shadow: var(--shadow-popover);"
		>
			{#if item.tone === 'success'}
				<Check class="size-3.5 shrink-0 text-notion-green" />
			{:else if item.tone === 'error'}
				<ExclamationTriangle class="size-3.5 shrink-0 text-notion-red" />
			{:else}
				<InfoCircled class="size-3.5 shrink-0 text-ink-muted" />
			{/if}

			<span class="truncate">{item.message}</span>

			<button
				type="button"
				onclick={() => toast.dismiss(item.id)}
				aria-label="Dismiss notification"
				class="flex size-5 shrink-0 items-center justify-center rounded text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
			>
				<Cross2 class="size-3" />
			</button>
		</div>
	{/each}
</div>
