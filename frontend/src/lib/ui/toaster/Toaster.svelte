<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import CanonicalIcon from '../icon/CanonicalIcon.svelte';
	import { toast } from '#lib/stores/toast.svelte.js';

	interface Props {
		dismissLabel?: string;
	}

	let { dismissLabel = 'Dismiss' }: Props = $props();

	function easeOutExpo(t: number): number {
		return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
	}

	function toastTransition(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		const y = 12;
		const scale = 0.96;
		return {
			duration: params.duration ?? 200,
			easing: easeOutExpo,
			css: (t) =>
				`opacity: ${t}; transform: translateY(${(1 - t) * y}px) scale(${scale + (1 - scale) * t});`
		};
	}
</script>

<div class="toaster" aria-label="Notifications">
	{#each toast.items as item (item.id)}
		<div
			in:toastTransition={{ duration: 200 }}
			out:toastTransition={{ duration: 140 }}
			role={item.tone === 'error' ? 'alert' : 'status'}
			class="toast toast--{item.tone}"
		>
			{#if item.tone === 'success'}
				<CanonicalIcon name="success-fill" class="toast__icon" size={16} />
			{:else if item.tone === 'error'}
				<CanonicalIcon name="error-fill" class="toast__icon" size={16} />
			{:else}
				<CanonicalIcon name="information" class="toast__icon" size={16} />
			{/if}

			<span class="toast__message">{item.message}</span>

			<button
				type="button"
				onclick={() => toast.dismiss(item.id)}
				aria-label={dismissLabel}
				class="toast__dismiss"
			>
				<CanonicalIcon name="close" size={14} />
			</button>
		</div>
	{/each}
</div>
