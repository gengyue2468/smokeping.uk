<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import { Check, DoubleArrowRight, ExternalLink, Link2 } from 'svelte-radix';
	import ChartPreview from '#lib/components/ChartPreview.svelte';
	import ExpandIcon from '#lib/components/ExpandIcon.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import {
		formatHktDateTime,
		getProbeTerms,
		sidePeek,
		smokepingStore,
		t,
		targetHref,
		toast,
		type SmokepingRange
	} from '#lib';

	let activeSource = $state<string | null>(null);
	let activeRange = $state<SmokepingRange>('3h');
	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;

	const target = $derived(
		sidePeek.targetId ? (smokepingStore.targetById.get(sidePeek.targetId) ?? null) : null
	);

	const fullPageHref = $derived(
		sidePeek.targetId
			? targetHref(sidePeek.targetId, {
					source: activeSource ?? sidePeek.initialSource,
					range: activeRange
				})
			: '/'
	);

	const lastSampleUpdatedAt = $derived.by<number | null>(() => {
		const tid = sidePeek.targetId;
		if (!tid || !target) return null;
		const src = activeSource ?? sidePeek.initialSource;
		if (src && src !== 'all') {
			return smokepingStore.sampleMap.get(`${tid}::${src}`)?.updatedAt ?? null;
		}
		let latest: number | null = null;
		for (const id of target.sources) {
			const ts = smokepingStore.sampleMap.get(`${tid}::${id}`)?.updatedAt ?? null;
			if (ts !== null && (latest === null || ts > latest)) latest = ts;
		}
		return latest;
	});

	function formatStep(seconds: number | null | undefined): string {
		if (!seconds || seconds <= 0) return '—';
		if (seconds < 60) return `${seconds}s`;
		if (seconds < 3600) {
			const m = seconds / 60;
			return Number.isInteger(m) ? `${m}m` : `${m.toFixed(1)}m`;
		}
		if (seconds < 86400) {
			const h = seconds / 3600;
			return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
		}
		const d = seconds / 86400;
		return Number.isInteger(d) ? `${d}d` : `${d.toFixed(1)}d`;
	}

	function easeOutExpo(tVal: number): number {
		return tVal === 1 ? 1 : 1 - Math.pow(2, -10 * tVal);
	}

	function slideRight(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		return {
			duration: params.duration ?? 220,
			easing: easeOutExpo,
			css: (tVal) => `transform: translateX(${(1 - tVal) * 100}%);`
		};
	}

	function fadeBackdrop(_node: Element): TransitionConfig {
		return {
			duration: 180,
			easing: easeOutExpo,
			css: (tVal) => `opacity: ${tVal};`
		};
	}

	async function copyLink() {
		try {
			const abs = new URL(fullPageHref, window.location.origin).href;
			await navigator.clipboard.writeText(abs);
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

	function handleWindowKeydown(event: KeyboardEvent) {
		if (sidePeek.open && event.key === 'Escape') {
			sidePeek.close();
		}
	}
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if sidePeek.open && sidePeek.targetId}
	<!-- Mobile backdrop (desktop stays interactive so users can click another table row) -->
	<button
		type="button"
		transition:fadeBackdrop
		onclick={() => sidePeek.close()}
		aria-label={t('common.closeSidePeek')}
		class="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] md:hidden"
	></button>

	<aside
		in:slideRight={{ duration: 220 }}
		out:slideRight={{ duration: 170 }}
		aria-label={t('common.openInSidePeek')}
		class="fixed top-0 right-0 bottom-0 z-50 flex w-full max-w-[540px] flex-col border-l border-line bg-surface text-ink"
		style="box-shadow: var(--shadow-popover);"
	>
		<!-- Notion Side Peek header -->
		<div
			class="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-line-subtle px-3"
		>
			<div class="flex items-center gap-0.5">
				<Tooltip text={t('common.closeSidePeek')} side="bottom">
					{#snippet trigger({ props })}
						<button
							{...props}
							type="button"
							onclick={() => sidePeek.close()}
							aria-label={t('common.closeSidePeek')}
							class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
						>
							<DoubleArrowRight class="size-3.5" />
						</button>
					{/snippet}
				</Tooltip>

				<Tooltip text={t('common.openAsFullPage')} side="bottom">
					{#snippet trigger({ props })}
						<a
							{...props}
							href={fullPageHref}
							onclick={() => sidePeek.close()}
							aria-label={t('common.openAsFullPage')}
							class="flex size-6 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
						>
							<ExpandIcon class="size-3.5" />
						</a>
					{/snippet}
				</Tooltip>
			</div>

			<div class="flex items-center gap-0.5">
				<Tooltip text={copied ? t('common.copied') : t('common.copyLink')} side="bottom">
					{#snippet trigger({ props })}
						<button
							{...props}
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

				<Tooltip text={t('common.openInNewTab')} side="bottom">
					{#snippet trigger({ props })}
						<a
							{...props}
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
			</div>
		</div>

		<!-- Body -->
		<div class="sidebar-scroll flex-1 space-y-5 overflow-y-auto p-5">
			<ChartPreview
				targetId={sidePeek.targetId}
				initialSource={sidePeek.initialSource}
				onMetaChange={({ source, range }) => {
					activeSource = source;
					activeRange = range;
				}}
			/>

			{#if target}
				<dl class="space-y-2 border-t border-line-subtle pt-4 text-xs">
					<div class="flex items-baseline gap-3">
						<dt class="w-24 shrink-0 text-ink-muted">{t('target.propProbe')}</dt>
						<dd class="min-w-0 truncate text-ink">
							{target.probe ?? '—'}{#if target.lookup}
								<span class="text-ink-muted"> / </span>{target.lookup}{/if}
						</dd>
					</div>
					<div class="flex items-baseline gap-3">
						<dt class="w-24 shrink-0 text-ink-muted">{t('target.propInterval')}</dt>
						<dd class="text-ink tabular-nums">
							{formatStep(target.step)}
							<span class="text-ink-muted">/</span>
							{t(getProbeTerms(target.probe).countKey, { count: target.pings })}
						</dd>
					</div>
					<div class="flex items-baseline gap-3">
						<dt class="w-24 shrink-0 text-ink-muted">{t('target.propSources')}</dt>
						<dd class="text-ink tabular-nums">
							{t('common.probesCount', { count: target.sources.length })}
						</dd>
					</div>
					<div class="flex items-baseline gap-3">
						<dt class="w-24 shrink-0 text-ink-muted">{t('target.propLastSample')}</dt>
						<dd class="text-ink tabular-nums">{formatHktDateTime(lastSampleUpdatedAt)}</dd>
					</div>
					{#if target.remark}
						<div class="flex items-baseline gap-3">
							<dt class="w-24 shrink-0 text-ink-muted">{t('target.propRemark')}</dt>
							<dd class="text-ink-secondary">{target.remark}</dd>
						</div>
					{/if}
				</dl>
			{/if}
		</div>
	</aside>
{/if}
