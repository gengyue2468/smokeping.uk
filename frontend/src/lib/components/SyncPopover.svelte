<script lang="ts">
	import { Popover } from 'bits-ui';
	import { SkeletonBox } from 'skullet/svelte';
	import { ExclamationTriangle, Reload } from 'svelte-radix';
	import { scaleFadeTransition } from '#lib/utils/ui.js';
	import { formatHktDateTime, formatHktTime, smokepingStore, t, type RefreshInterval } from '#lib';

	let open = $state(false);
	let closeTimer: ReturnType<typeof setTimeout> | null = null;

	const syncWarning = $derived(
		smokepingStore.syncError || smokepingStore.syncStale || smokepingStore.syncFuture
	);

	const REFRESH_OPTIONS = $derived<Array<{ id: RefreshInterval; label: string }>>([
		{ id: 'off', label: t('layout.refreshOff') },
		{ id: '30s', label: '30s' },
		{ id: '1m', label: '1m' },
		{ id: '5m', label: '5m' }
	]);

	const checkSummary = $derived.by(() => {
		const summary = smokepingStore.summary;
		if (!summary) return null;
		const active = summary.samples.filter((s) => s.available && !s.stale).length;
		return {
			probes: smokepingStore.probeSources.length,
			active,
			total: summary.samples.length
		};
	});

	function cancelClose() {
		if (closeTimer !== null) {
			clearTimeout(closeTimer);
			closeTimer = null;
		}
	}

	function handleEnter() {
		cancelClose();
		open = true;
	}

	function handleLeave() {
		cancelClose();
		closeTimer = setTimeout(() => {
			open = false;
			closeTimer = null;
		}, 140);
	}

	$effect(() => () => cancelClose());

	function popoverTransition(node: Element, params: { duration?: number } = {}) {
		return scaleFadeTransition(node, { duration: params.duration ?? 150, y: -4, scale: 0.96 });
	}
</script>

<Popover.Root bind:open>
	<Popover.Trigger
		type="button"
		onmouseenter={handleEnter}
		onmouseleave={handleLeave}
		class="mr-0.5 hidden h-6 items-center gap-1.5 rounded px-2 text-[11px] whitespace-nowrap transition-colors sm:inline-flex {syncWarning
			? 'bg-status-warn-bg/60 text-status-warn hover:bg-status-warn-bg/85'
			: open
				? 'bg-surface-hover text-ink-secondary'
				: 'text-ink-muted hover:bg-surface-hover hover:text-ink-secondary'}"
	>
		{#if syncWarning}
			<ExclamationTriangle class="size-3 shrink-0" />
		{/if}
		{#if smokepingStore.sync}
			<span>{t('layout.syncCompleted')}</span>
			<span class="tabular-nums {syncWarning ? 'font-medium' : ''}">
				{formatHktTime(smokepingStore.sync.completedAt)}
			</span>
		{:else if smokepingStore.syncError}
			<span>{t('layout.syncUnavailable')}</span>
		{:else}
			<SkeletonBox width="92px" height="11px" radius="3px" />
		{/if}
	</Popover.Trigger>

	<Popover.Portal>
		<Popover.Content forceMount side="bottom" align="end" sideOffset={6}>
			{#snippet child({ wrapperProps, props, open: isOpen })}
				{#if isOpen}
					<div
						{...wrapperProps}
						onmouseenter={handleEnter}
						onmouseleave={handleLeave}
						style="{typeof wrapperProps.style === 'string' ? wrapperProps.style : ''}; z-index: 60;"
					>
						<div
							{...props}
							in:popoverTransition|global={{ duration: 150 }}
							out:popoverTransition={{ duration: 100 }}
							class="w-72 rounded-lg border border-line bg-surface-elevated text-xs text-ink outline-none"
							style="box-shadow: var(--shadow-popover);"
						>
							<!-- Header -->
							<div class="flex items-center justify-between border-b border-line-subtle px-3 py-2">
								<span class="text-[11px] font-medium text-ink-secondary">
									{t('layout.syncStatus')}
								</span>
								<button
									type="button"
									onclick={() => smokepingStore.refreshAll(true)}
									disabled={smokepingStore.refreshing}
									class="inline-flex h-5 items-center gap-1 rounded px-1.5 text-[11px] text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95 disabled:opacity-50"
								>
									<Reload class="size-3 {smokepingStore.refreshing ? 'animate-spin' : ''}" />
									<span>{t('layout.refreshNow')}</span>
								</button>
							</div>

							<!-- Metadata rows -->
							<div class="space-y-2 px-3 py-2.5 text-[11px]">
								<div class="flex items-center justify-between gap-3">
									<span class="text-ink-muted">{t('layout.syncCompleted')}</span>
									<span class="text-ink-secondary tabular-nums">
										{#if smokepingStore.sync}
											{formatHktDateTime(smokepingStore.sync.completedAt, { seconds: true })}
										{:else}
											—
										{/if}
									</span>
								</div>

								{#if smokepingStore.sync?.generation}
									<div class="flex items-center justify-between gap-3">
										<span class="text-ink-muted">{t('layout.syncGeneration')}</span>
										<code
											class="rounded bg-surface-tertiary px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary"
										>
											{smokepingStore.sync.generation.slice(0, 8)}
										</code>
									</div>
								{/if}

								{#if checkSummary}
									<div class="flex items-center justify-between gap-3">
										<span class="text-ink-muted">{t('layout.syncProbes')}</span>
										<span class="text-ink-secondary tabular-nums">
											{checkSummary.probes} ({checkSummary.active}/{checkSummary.total})
										</span>
									</div>
								{/if}

								<div class="flex items-center justify-between gap-3 pt-0.5">
									<span class="text-ink-muted">{t('layout.autoRefresh')}</span>
									<div class="inline-flex items-center gap-0.5 rounded bg-surface-secondary p-0.5">
										{#each REFRESH_OPTIONS as opt (opt.id)}
											<button
												type="button"
												onclick={() => smokepingStore.setRefreshInterval(opt.id)}
												class="rounded px-1.5 py-0.5 text-[10px] transition-colors {smokepingStore.refreshInterval ===
												opt.id
													? 'bg-surface-elevated font-medium text-ink shadow-xs'
													: 'text-ink-muted hover:text-ink'}"
											>
												{opt.label}
											</button>
										{/each}
									</div>
								</div>

								{#if syncWarning}
									<div
										class="mt-1 flex items-center gap-1.5 rounded bg-status-warn-bg/55 px-2 py-1.5 text-[11px] text-status-warn"
									>
										<ExclamationTriangle class="size-3 shrink-0" />
										<span>
											{#if smokepingStore.syncError}
												{t('layout.syncUnavailable')}
											{:else if smokepingStore.syncFuture}
												{t('layout.syncFuture')}
											{:else}
												{t('layout.syncStale')}
											{/if}
										</span>
									</div>
								{/if}
							</div>
						</div>
					</div>
				{/if}
			{/snippet}
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>
