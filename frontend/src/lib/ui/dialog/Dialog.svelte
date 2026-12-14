<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Dialog as BitsDialog } from 'bits-ui';
	import { ArrowTopRight, Check, Cross2, Link2 } from 'svelte-radix';
	import Button from '../button/Button.svelte';
	import Icon from '../icon/Icon.svelte';
	import Separator from '../separator/Separator.svelte';
	import Tooltip from '../tooltip/Tooltip.svelte';
	import { CopyState } from '../../utils/clipboard.svelte.js';
	import { fadeTransition as overlayTransition, scaleFadeTransition } from '../../utils/motion.js';

	export interface DialogLabels {
		openAsFullPage?: string;
		openInNewTab?: string;
		copyLink?: string;
		copied?: string;
		toastCopied?: string;
		toastCopyFailed?: string;
		close?: string;
	}

	interface Props {
		open: boolean;
		title: string;
		subtitle?: string;
		fullPageHref?: string;
		size?: 'md' | 'lg' | 'xl';
		flush?: boolean;
		labels?: DialogLabels;
		children?: Snippet;
	}

	let {
		open = $bindable(false),
		title,
		subtitle,
		fullPageHref,
		size = 'lg',
		flush = false,
		labels,
		children
	}: Props = $props();

	const clipboard = new CopyState();
	const copied = $derived(clipboard.copied);

	const sizeClass = $derived(
		size === 'md' ? 'max-w-2xl' : size === 'xl' ? 'max-w-5xl' : 'max-w-4xl'
	);

	function panelTransition(node: Element, params: { duration?: number } = {}) {
		return scaleFadeTransition(node, { duration: params.duration ?? 190, y: 8, scale: 0.97 });
	}

	function copyLink() {
		if (!fullPageHref) return;
		void clipboard.copy(
			new URL(fullPageHref, window.location.origin).href,
			labels?.toastCopied,
			labels?.toastCopyFailed
		);
	}
</script>

<BitsDialog.Root bind:open>
	<BitsDialog.Portal>
		<BitsDialog.Overlay forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						in:overlayTransition|global={{ duration: 160 }}
						out:overlayTransition={{ duration: 130 }}
						class="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]"
					></div>
				{/if}
			{/snippet}
		</BitsDialog.Overlay>

		<BitsDialog.Content forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-1rem)] -translate-x-1/2 -translate-y-1/2 outline-none sm:w-[calc(100vw-2rem)] {sizeClass}"
					>
						<div
							in:panelTransition|global={{ duration: 190 }}
							out:panelTransition={{ duration: 140 }}
							class="flex max-h-[88svh] flex-col overflow-hidden rounded-md border border-line bg-surface text-ink sm:max-h-[82svh]"
							style="box-shadow: var(--shadow-popover);"
						>
							<div
								class="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-line-subtle px-3.5"
							>
								<div class="flex min-w-0 items-baseline gap-2.5">
									<BitsDialog.Title
										class="min-w-0 truncate text-[13px] font-semibold tracking-tight text-ink"
									>
										{title}
									</BitsDialog.Title>
									{#if subtitle}
										<span class="shrink-0 text-xs text-ink-muted">{subtitle}</span>
									{/if}
								</div>

								<div class="flex shrink-0 items-center gap-0.5">
									{#if fullPageHref}
										<Tooltip text={labels?.openAsFullPage ?? 'Open as full page'} side="bottom">
											{#snippet trigger({ props: tipProps })}
												<Button
													{...tipProps}
													variant="ghost"
													size="icon-sm"
													href={fullPageHref}
													onclick={() => (open = false)}
													aria-label={labels?.openAsFullPage ?? 'Open as full page'}
												>
													<Icon name="expand" class="size-3.5" />
												</Button>
											{/snippet}
										</Tooltip>

										<Tooltip text={labels?.openInNewTab ?? 'Open in new tab'} side="bottom">
											{#snippet trigger({ props: tipProps })}
												<Button
													{...tipProps}
													variant="ghost"
													size="icon-sm"
													href={fullPageHref}
													target="_blank"
													rel="noopener noreferrer"
													aria-label={labels?.openInNewTab ?? 'Open in new tab'}
												>
													<ArrowTopRight class="size-3.5" />
												</Button>
											{/snippet}
										</Tooltip>

										<Tooltip
											text={copied
												? (labels?.copied ?? 'Copied')
												: (labels?.copyLink ?? 'Copy link')}
											side="bottom"
										>
											{#snippet trigger({ props: tipProps })}
												<Button
													{...tipProps}
													variant="ghost"
													size="icon-sm"
													onclick={copyLink}
													aria-label={labels?.copyLink ?? 'Copy link'}
												>
													{#if copied}
														<Check class="size-3.5 text-status-ok" />
													{:else}
														<Link2 class="size-3.5" />
													{/if}
												</Button>
											{/snippet}
										</Tooltip>

										<Separator orientation="vertical" class="mx-1" />
									{/if}

									<Tooltip text={labels?.close ?? 'Close'} side="bottom">
										{#snippet trigger({ props: tipProps })}
											<BitsDialog.Close
												{...tipProps}
												aria-label={labels?.close ?? 'Close'}
												class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
											>
												<Cross2 class="size-3.5" />
											</BitsDialog.Close>
										{/snippet}
									</Tooltip>
								</div>
							</div>

							<div
								class="min-w-0 flex-1 {flush
									? 'min-h-0 overflow-hidden'
									: 'sidebar-scroll overflow-y-auto p-4'}"
							>
								{@render children?.()}
							</div>
						</div>
					</div>
				{/if}
			{/snippet}
		</BitsDialog.Content>
	</BitsDialog.Portal>
</BitsDialog.Root>
