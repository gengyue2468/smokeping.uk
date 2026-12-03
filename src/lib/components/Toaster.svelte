<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import { CheckCircled, Cross2, ExclamationTriangle, InfoCircled } from 'svelte-radix';
	import { toast } from '#lib';

	function easeOutExpo(t: number): number {
		return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
	}

	function toastTransition(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		const duration = params.duration ?? 200;
		return {
			duration,
			easing: easeOutExpo,
			css: (t) =>
				`opacity: ${t}; transform: translateY(${(1 - t) * 12}px) scale(${0.96 + 0.04 * t});`
		};
	}
</script>

<div
	aria-live="polite"
	aria-atomic="false"
	class="pointer-events-none fixed bottom-5 left-1/2 z-[90] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-2"
>
	{#each toast.items as item (item.id)}
		<div
			in:toastTransition={{ duration: 200 }}
			out:toastTransition={{ duration: 140 }}
			role="status"
			class="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-md border border-white/12 bg-[#2f2f2f] py-2 pr-2 pl-3 text-[13px] font-medium text-white/95 dark:border-white/15 dark:bg-[#343434]"
			style="box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32), 0 2px 6px rgba(0, 0, 0, 0.2);"
		>
			{#if item.tone === 'success'}
				<CheckCircled class="size-4 shrink-0 text-[#4dab9a]" />
			{:else if item.tone === 'error'}
				<ExclamationTriangle class="size-4 shrink-0 text-[#ff7369]" />
			{:else}
				<InfoCircled class="size-4 shrink-0 text-[#529cca]" />
			{/if}

			<span class="truncate">{item.message}</span>

			<button
				type="button"
				onclick={() => toast.dismiss(item.id)}
				aria-label="Dismiss notification"
				class="flex size-5 shrink-0 items-center justify-center rounded text-white/55 transition-colors hover:bg-white/10 hover:text-white"
			>
				<Cross2 class="size-3.5" />
			</button>
		</div>
	{/each}
</div>
