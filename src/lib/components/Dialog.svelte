<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TransitionConfig } from 'svelte/transition';
	import { Dialog as BitsDialog } from 'bits-ui';
	import { Check, Cross2, ExternalLink, Link2 } from 'svelte-radix';
	import ExpandIcon from '#lib/components/ExpandIcon.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import { t, toast } from '#lib';

	interface Props {
		open: boolean;
		title: string;
		subtitle?: string;
		fullPageHref?: string;
		size?: 'md' | 'lg' | 'xl';
		flush?: boolean;
		children?: Snippet;
	}

	let {
		open = $bindable(false),
		title,
		subtitle,
		fullPageHref,
		size = 'lg',
		flush = false,
		children
	}: Props = $props();

	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;

	const sizeClass = $derived(
		size === 'md' ? 'max-w-2xl' : size === 'xl' ? 'max-w-5xl' : 'max-w-4xl'
	);

	function easeOutExpo(t: number): number {
		return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
	}

	function overlayTransition(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		return {
			duration: params.duration ?? 160,
			easing: easeOutExpo,
			css: (t) => `opacity: ${t};`
		};
	}

	function panelTransition(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		return {
			duration: params.duration ?? 190,
			easing: easeOutExpo,
			css: (t) =>
				`opacity: ${t}; transform: translateY(${(1 - t) * 8}px) scale(${0.97 + 0.03 * t});`
		};
	}

	async function copyLink() {
		if (!fullPageHref) return;
		try {
			const absolute = new URL(fullPageHref, window.location.origin).href;
			await navigator.clipboard.writeText(absolute);
			copied = true;
			toast.success(t('toast.linkCopied'));
			if (copyTimer) clearTimeout(copyTimer);
			copyTimer = setTimeout(() => {
				copied = false;
				copyTimer = null;
			}, 1500);
		} catch {
			toast.error(t('toast.copyFailed'));
		}
	}
</script>

<BitsDialog.Root bind:open>
	<BitsDialog.Portal>
		<BitsDialog.Overlay forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						in:overlayTransition={{ duration: 160 }}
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
							in:panelTransition={{ duration: 190 }}
							out:panelTransition={{ duration: 140 }}
							class="flex max-h-[88svh] flex-col overflow-hidden rounded-md border border-line bg-surface text-ink sm:max-h-[82svh]"
							style="box-shadow: var(--shadow-popover);"
						>
							<!-- Notion Center Peek header -->
							<div
								class="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-line-subtle px-3.5"
							>
								<div class="flex min-w-0 items-baseline gap-2.5">
									<BitsDialog.Title
										class="min-w-0 truncate text-[13px] font-semibold tracking-tight text-ink"
									>
										<TargetLabel text={title} />
									</BitsDialog.Title>
									{#if subtitle}
										<span class="shrink-0 text-xs text-ink-muted">{subtitle}</span>
									{/if}
								</div>

								<div class="flex shrink-0 items-center gap-0.5">
									{#if fullPageHref}
										<Tooltip text={t('common.openAsFullPage')} side="bottom">
											{#snippet trigger({ props: tipProps })}
												<a
													{...tipProps}
													href={fullPageHref}
													onclick={() => (open = false)}
													aria-label={t('common.openAsFullPage')}
													class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
												>
													<ExpandIcon class="size-3.5" />
												</a>
											{/snippet}
										</Tooltip>

										<Tooltip text={t('common.openInNewTab')} side="bottom">
											{#snippet trigger({ props: tipProps })}
												<a
													{...tipProps}
													href={fullPageHref}
													target="_blank"
													rel="noopener noreferrer"
													aria-label={t('common.openInNewTab')}
													class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
												>
													<ExternalLink class="size-3.5" />
												</a>
											{/snippet}
										</Tooltip>

										<Tooltip
											text={copied ? t('common.copied') : t('common.copyLink')}
											side="bottom"
										>
											{#snippet trigger({ props: tipProps })}
												<button
													{...tipProps}
													type="button"
													onclick={copyLink}
													aria-label={t('common.copyLink')}
													class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
												>
													{#if copied}
														<Check class="size-3.5 text-notion-green" />
													{:else}
														<Link2 class="size-3.5" />
													{/if}
												</button>
											{/snippet}
										</Tooltip>

										<span class="mx-1 h-3.5 w-px bg-line-subtle" aria-hidden="true"></span>
									{/if}

									<Tooltip text={t('common.close')} side="bottom">
										{#snippet trigger({ props: tipProps })}
											<BitsDialog.Close
												{...tipProps}
												aria-label={t('common.close')}
												class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
											>
												<Cross2 class="size-3.5" />
											</BitsDialog.Close>
										{/snippet}
									</Tooltip>
								</div>
							</div>

							<!-- Scrollable body -->
							<div
								class="flex-1 {flush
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
