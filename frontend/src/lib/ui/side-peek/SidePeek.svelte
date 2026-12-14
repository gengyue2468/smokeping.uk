<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TransitionConfig } from 'svelte/transition';
	import { ArrowTopRight, Check, DoubleArrowRight, Link2 } from 'svelte-radix';
	import Icon from '../icon/Icon.svelte';
	import Tooltip from '../tooltip/Tooltip.svelte';
	import { CopyState } from '../../utils/clipboard.svelte.js';
	import { easeOutExpo, fadeTransition as fadeBackdrop } from '../../utils/motion.js';

	export interface SidePeekLabels {
		title?: string;
		close?: string;
		openAsFullPage?: string;
		openInNewTab?: string;
		copyLink?: string;
		copied?: string;
		toastCopied?: string;
		toastCopyFailed?: string;
	}

	interface Props {
		open: boolean;
		fullPageHref?: string;
		width?: string;
		labels?: SidePeekLabels;
		headerActions?: Snippet;
		children?: Snippet;
	}

	let {
		open = $bindable(false),
		fullPageHref,
		width = '540px',
		labels,
		headerActions,
		children
	}: Props = $props();

	const clipboard = new CopyState();
	const copied = $derived(clipboard.copied);

	function slideRight(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		return {
			duration: params.duration ?? 220,
			easing: easeOutExpo,
			css: (t) => `transform: translateX(${(1 - t) * 100}%);`
		};
	}

	function copyLink() {
		if (!fullPageHref) return;
		void clipboard.copy(
			new URL(fullPageHref, window.location.origin).href,
			labels?.toastCopied,
			labels?.toastCopyFailed
		);
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		if (open && event.key === 'Escape') {
			open = false;
		}
	}
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if open}
	<!-- Mobile backdrop; desktop stays interactive so another row can be opened -->
	<button
		type="button"
		transition:fadeBackdrop
		onclick={() => (open = false)}
		aria-label={labels?.close ?? 'Close side peek'}
		class="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] md:hidden"
	></button>

	<aside
		in:slideRight={{ duration: 220 }}
		out:slideRight={{ duration: 170 }}
		aria-label={labels?.title ?? 'Side peek'}
		class="fixed top-0 right-0 bottom-0 z-50 flex w-full flex-col border-l border-line bg-surface text-ink"
		style="max-width: {width}; box-shadow: var(--shadow-popover);"
	>
		<div
			class="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-line-subtle px-3"
		>
			<div class="flex items-center gap-0.5">
				<Tooltip text={labels?.close ?? 'Close side peek'} side="bottom">
					{#snippet trigger({ props })}
						<button
							{...props}
							type="button"
							onclick={() => (open = false)}
							aria-label={labels?.close ?? 'Close side peek'}
							class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
						>
							<DoubleArrowRight class="size-3.5" />
						</button>
					{/snippet}
				</Tooltip>

				{#if fullPageHref}
					<Tooltip text={labels?.openAsFullPage ?? 'Open as full page'} side="bottom">
						{#snippet trigger({ props })}
							<a
								{...props}
								href={fullPageHref}
								onclick={() => (open = false)}
								aria-label={labels?.openAsFullPage ?? 'Open as full page'}
								class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
							>
								<Icon name="expand" class="size-3.5" />
							</a>
						{/snippet}
					</Tooltip>
				{/if}
			</div>

			<div class="flex items-center gap-0.5">
				{@render headerActions?.()}

				{#if fullPageHref}
					<Tooltip
						text={copied ? (labels?.copied ?? 'Copied') : (labels?.copyLink ?? 'Copy link')}
						side="bottom"
					>
						{#snippet trigger({ props })}
							<button
								{...props}
								type="button"
								onclick={copyLink}
								aria-label={labels?.copyLink ?? 'Copy link'}
								class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
							>
								{#if copied}
									<Check class="size-3.5 text-status-ok" />
								{:else}
									<Link2 class="size-3.5" />
								{/if}
							</button>
						{/snippet}
					</Tooltip>

					<Tooltip text={labels?.openInNewTab ?? 'Open in new tab'} side="bottom">
						{#snippet trigger({ props })}
							<a
								{...props}
								href={fullPageHref}
								target="_blank"
								rel="noopener noreferrer"
								aria-label={labels?.openInNewTab ?? 'Open in new tab'}
								class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
							>
								<ArrowTopRight class="size-3.5" />
							</a>
						{/snippet}
					</Tooltip>
				{/if}
			</div>
		</div>

		<div class="sidebar-scroll flex-1 overflow-y-auto p-5">
			{@render children?.()}
		</div>
	</aside>
{/if}
