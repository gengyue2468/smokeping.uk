<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import { page } from '$app/state';
	import { Popover } from 'bits-ui';
	import { Check, Link2 } from 'svelte-radix';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import { siteConfig, stripLabelPrefix, t, toast } from '#lib';

	interface Props {
		pageTitle: string;
	}

	let { pageTitle }: Props = $props();

	let open = $state(false);
	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;

	const shareUrl = $derived(page.url.href);
	const cleanTitle = $derived(stripLabelPrefix(pageTitle));
	const shareText = $derived(`${cleanTitle} / ${siteConfig.title}`);

	function easeOutExpo(tVal: number): number {
		return tVal === 1 ? 1 : 1 - Math.pow(2, -10 * tVal);
	}

	function popoverTransition(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		return {
			duration: params.duration ?? 150,
			easing: easeOutExpo,
			css: (tVal) =>
				`opacity: ${tVal}; transform: translateY(${(1 - tVal) * -4}px) scale(${0.96 + 0.04 * tVal});`
		};
	}

	async function copyUrl() {
		try {
			await navigator.clipboard.writeText(shareUrl);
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

	const socialLinks = $derived([
		{
			id: 'x',
			label: 'X',
			href: `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`
		},
		{
			id: 'telegram',
			label: 'Telegram',
			href: `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`
		},
		{
			id: 'linkedin',
			label: 'LinkedIn',
			href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`
		},
		{
			id: 'email',
			label: t('layout.shareEmail'),
			href: `mailto:?subject=${encodeURIComponent(shareText)}&body=${encodeURIComponent(shareUrl)}`
		}
	]);
</script>

<Popover.Root bind:open>
	<Tooltip text={t('layout.share')} side="bottom">
		{#snippet trigger({ props: tipProps })}
			<Popover.Trigger
				{...tipProps}
				type="button"
				aria-label={t('layout.share')}
				class="flex size-6 items-center justify-center rounded transition-colors active:scale-95 {open
					? 'bg-surface-active text-ink'
					: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
			>
				<!-- Notion-style share icon (box with upward arrow) -->
				<svg
					viewBox="0 0 16 16"
					fill="none"
					stroke="currentColor"
					stroke-width="1.4"
					stroke-linecap="round"
					stroke-linejoin="round"
					class="size-3.5"
					aria-hidden="true"
				>
					<path d="M8 2.25v7.25" />
					<path d="M5.25 4.75 8 2l2.75 2.75" />
					<path d="M3.25 8.5v4a1.25 1.25 0 0 0 1.25 1.25h7a1.25 1.25 0 0 0 1.25-1.25v-4" />
				</svg>
			</Popover.Trigger>
		{/snippet}
	</Tooltip>

	<Popover.Portal>
		<Popover.Content forceMount side="bottom" align="end" sideOffset={6}>
			{#snippet child({ wrapperProps, props, open: isOpen })}
				{#if isOpen}
					<div
						{...wrapperProps}
						style="{typeof wrapperProps.style === 'string' ? wrapperProps.style : ''}; z-index: 60;"
					>
						<div
							{...props}
							in:popoverTransition={{ duration: 150 }}
							out:popoverTransition={{ duration: 110 }}
							class="w-[330px] max-w-[calc(100vw-1.5rem)] space-y-3 rounded-md border border-line bg-surface-elevated p-3.5 text-ink outline-none"
							style="box-shadow: var(--shadow-popover);"
						>
							<p class="text-center text-[13px] font-semibold tracking-tight text-ink">
								{t('layout.sharePage')}
							</p>

							<div class="flex items-center gap-2">
								<input
									type="text"
									readonly
									value={shareUrl}
									aria-label="Share URL"
									onclick={(e) => e.currentTarget.select()}
									class="h-8 min-w-0 flex-1 rounded border border-line bg-surface px-2.5 text-xs text-ink-secondary tabular-nums focus:border-accent focus:outline-none"
								/>
								<button
									type="button"
									onclick={copyUrl}
									class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover active:scale-[0.98]"
								>
									{#if copied}
										<Check class="size-3.5" />
										<span>{t('common.copied')}</span>
									{:else}
										<Link2 class="size-3.5" />
										<span>{t('common.copyLink')}</span>
									{/if}
								</button>
							</div>

							<div class="flex items-center justify-center gap-2">
								{#each socialLinks as item (item.id)}
									<Tooltip text={item.label} side="bottom">
										{#snippet trigger({ props: tipProps })}
											<a
												{...tipProps}
												href={item.href}
												target={item.id === 'email' ? undefined : '_blank'}
												rel={item.id === 'email' ? undefined : 'noopener noreferrer'}
												aria-label={item.label}
												class="flex size-8 items-center justify-center rounded-full border border-line-subtle bg-surface-secondary/70 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
											>
												{#if item.id === 'x'}
													<svg
														viewBox="0 0 24 24"
														fill="currentColor"
														class="size-3.5"
														aria-hidden="true"
													>
														<path
															d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"
														/>
													</svg>
												{:else if item.id === 'telegram'}
													<svg
														viewBox="0 0 24 24"
														fill="currentColor"
														class="size-3.5"
														aria-hidden="true"
													>
														<path
															d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm4.962 7.224c.1-.002.321.023.465.14a.5.5 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635"
														/>
													</svg>
												{:else if item.id === 'linkedin'}
													<svg
														viewBox="0 0 24 24"
														fill="currentColor"
														class="size-3.5"
														aria-hidden="true"
													>
														<path
															d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065m1.782 13.019H3.555V9h3.564zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0z"
														/>
													</svg>
												{:else}
													<svg
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														stroke-width="1.8"
														stroke-linecap="round"
														stroke-linejoin="round"
														class="size-3.5"
														aria-hidden="true"
													>
														<rect width="20" height="16" x="2" y="4" rx="2" />
														<path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
													</svg>
												{/if}
											</a>
										{/snippet}
									</Tooltip>
								{/each}
							</div>
						</div>
					</div>
				{/if}
			{/snippet}
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>
