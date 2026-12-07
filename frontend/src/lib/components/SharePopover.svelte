<script lang="ts">
	import { page } from '$app/state';
	import { Popover } from 'bits-ui';
	import { Check, Link2 } from 'svelte-radix';
	import Icon from '#lib/components/Icon.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import type { UiIconName } from '#lib/components/icons.js';
	import { scaleFadeTransition } from '#lib/utils/ui.js';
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

	function popoverTransition(node: Element, params: { duration?: number } = {}) {
		return scaleFadeTransition(node, { duration: params.duration ?? 150, y: -4, scale: 0.96 });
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

	const socialLinks = $derived<Array<{ id: UiIconName; label: string; href: string }>>([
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
												<Icon name={item.id} class="size-3.5" />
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
