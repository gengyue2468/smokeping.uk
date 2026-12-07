<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import { Skeleton, SkeletonBox } from 'skullet/svelte';
	import { Reload } from 'svelte-radix';
	import SmokepingChart from '#lib/components/SmokepingChart.svelte';
	import Tabs, { type TabItem } from '#lib/components/Tabs.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import {
		appState,
		appStore,
		getProbeTerms,
		i18n,
		isCancelError,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingApi,
		smokepingStore,
		t,
		type SmokepingHistory,
		type SmokepingRange,
		type SmokepingSource
	} from '#lib';

	interface Props {
		targetId: string;
		initialSource?: string | null;
		onMetaChange?: (meta: { source: string; range: SmokepingRange }) => void;
	}

	let { targetId, initialSource = null, onMetaChange }: Props = $props();

	const RANGES: Array<{ id: SmokepingRange; label: string }> = [
		{ id: '3h', label: '3h' },
		{ id: '10h', label: '10h' },
		{ id: '30h', label: '30h' },
		{ id: '10d', label: '10d' },
		{ id: '360d', label: '360d' }
	];

	let userSource = $state<string | null>(null);
	let yScale = $state<'zero' | 'auto'>('zero');
	let history = $state<SmokepingHistory | null>(null);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let reloadNonce = $state(0);

	const selectedRange = $derived<SmokepingRange>(appState.state.preferredRange);

	// Reset local source override when switching previewed target/initialSource
	$effect(() => {
		void targetId;
		void initialSource;
		userSource = null;
	});

	const target = $derived(smokepingStore.targetById.get(targetId) ?? null);
	const probeTerms = $derived(getProbeTerms(target?.probe));

	const targetSources = $derived.by<SmokepingSource[]>(() => {
		if (!target) return [];
		return target.sources
			.map((id) => smokepingStore.sourceById.get(id))
			.filter((s): s is SmokepingSource => s !== undefined);
	});

	const activeSource = $derived.by<string>(() => {
		const candidate = userSource ?? initialSource ?? appState.state.preferredSource;
		if (candidate === 'all') {
			return targetSources.length > 1 ? 'all' : (targetSources[0]?.id ?? 'all');
		}
		if (candidate && targetSources.some((s) => s.id === candidate)) return candidate;
		return targetSources.length > 1 ? 'all' : (targetSources[0]?.id ?? 'all');
	});

	const requestedSourceIds = $derived<string[]>(
		activeSource === 'all' ? targetSources.map((s) => s.id) : [activeSource]
	);

	const sourceTabItems = $derived<TabItem[]>([
		...(targetSources.length > 1 ? [{ id: 'all', label: t('common.all') }] : []),
		...targetSources.map((s) => ({ id: s.id, label: resolveSourceLabel(s, i18n.locale) }))
	]);

	$effect(() => {
		onMetaChange?.({ source: activeSource, range: selectedRange });
	});

	$effect(() => {
		void reloadNonce;
		void smokepingStore.refreshTick;
		const currentTarget = targetId;
		const sources = requestedSourceIds;
		const range = selectedRange;

		if (!currentTarget || sources.length === 0) return;

		const controller = new AbortController();
		const tracked = smokepingStore.trackHistory();
		loading = true;
		error = null;

		smokepingApi
			.getHistory({ target: currentTarget, sources, range }, { signal: controller.signal })
			.then((data) => {
				if (controller.signal.aborted) return;
				tracked.finish(true, () => (history = data));
			})
			.catch((err: unknown) => {
				if (isCancelError(err) || controller.signal.aborted) return;
				tracked.finish(false);
				error = err instanceof Error ? err.message : t('chart.loadFailed');
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					loading = false;
				}
			});

		return () => {
			controller.abort();
			tracked.cancel();
		};
	});

	const primarySeries = $derived(
		activeSource !== 'all' && history
			? (history.series.find((s) => s.source === activeSource) ?? null)
			: null
	);

	function easeOutExpo(t: number): number {
		return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
	}

	function collapseFade(node: Element): TransitionConfig {
		const style = getComputedStyle(node);
		const height = parseFloat(style.height);
		const marginTop = parseFloat(style.marginTop);
		const marginBottom = parseFloat(style.marginBottom);
		return {
			duration: 200,
			easing: easeOutExpo,
			css: (t) =>
				`overflow: hidden; opacity: ${t}; height: ${t * height}px; margin-top: ${t * marginTop}px; margin-bottom: ${t * marginBottom}px;`
		};
	}

	function formatMsNum(value: number | null | undefined): string {
		if (value === null || value === undefined || Number.isNaN(value)) return '—';
		if (value < 10) return value.toFixed(2);
		if (value < 100) return value.toFixed(1);
		return String(Math.round(value));
	}

	function formatPercent(value: number | null | undefined): string {
		if (value === null || value === undefined || Number.isNaN(value)) return '—';
		if (value === 0) return '0%';
		if (value >= 10) return `${Math.round(value)}%`;
		return `${value.toFixed(1)}%`;
	}
</script>

<div class="flex min-w-0 flex-col gap-3">
	<!-- Target meta header -->
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div class="flex min-w-0 items-baseline gap-2">
			<h3 class="min-w-0 text-sm font-semibold text-ink">
				<TargetLabel text={resolveTargetLabel(targetId, target?.title ?? targetId, i18n.locale)} />
			</h3>
			{#if target?.probe}
				<span class="shrink-0 text-[11px] text-ink-muted">
					{target.probe}{#if target.lookup}
						/ {target.lookup}{/if}
				</span>
			{/if}
		</div>

		<div
			role="group"
			aria-label={t('chart.yScaleLabel')}
			class="inline-flex shrink-0 items-center rounded border border-line-subtle bg-surface p-0.5"
		>
			<button
				type="button"
				onclick={() => (yScale = 'zero')}
				aria-pressed={yScale === 'zero'}
				class="rounded-xs px-1.5 py-0.5 text-[10px] leading-none transition-colors {yScale ===
				'zero'
					? 'bg-accent-soft font-medium text-accent'
					: 'text-ink-muted hover:text-ink'}"
			>
				{t('chart.yScaleZero')}
			</button>
			<button
				type="button"
				onclick={() => (yScale = 'auto')}
				aria-pressed={yScale === 'auto'}
				class="rounded-xs px-1.5 py-0.5 text-[10px] leading-none transition-colors {yScale ===
				'auto'
					? 'bg-accent-soft font-medium text-accent'
					: 'text-ink-muted hover:text-ink'}"
			>
				{t('chart.yScaleAuto')}
			</button>
		</div>
	</div>

	<!-- Compact stats strip -->
	{#if activeSource !== 'all'}
		{@const med = primarySeries?.statistics.medianMs}
		{@const loss = primarySeries?.statistics.lossPercent}
		{@const showStatSkeleton = loading && !primarySeries}
		<div
			transition:collapseFade
			class="grid grid-cols-4 divide-x divide-line-subtle overflow-hidden rounded border border-line-subtle bg-surface-secondary/35"
		>
			<div class="px-2.5 py-1.5">
				<p class="text-[10px] text-ink-muted uppercase">{t('metric.last')}</p>
				<p class="mt-0.5 flex h-4 items-center text-xs font-semibold text-ink tabular-nums">
					{#if showStatSkeleton}
						<SkeletonBox width="44px" height="12px" radius="4px" />
					{:else if med && med.last !== null}
						{formatMsNum(med.last)}<span class="ml-0.5 text-[10px] font-normal text-ink-muted">
							ms
						</span>
					{:else}
						—
					{/if}
				</p>
			</div>
			<div class="px-2.5 py-1.5">
				<p class="text-[10px] text-ink-muted uppercase">{t('metric.avg')}</p>
				<p class="mt-0.5 flex h-4 items-center text-xs font-semibold text-ink tabular-nums">
					{#if showStatSkeleton}
						<SkeletonBox width="44px" height="12px" radius="4px" />
					{:else if med && med.average !== null}
						{formatMsNum(med.average)}<span class="ml-0.5 text-[10px] font-normal text-ink-muted">
							ms
						</span>
					{:else}
						—
					{/if}
				</p>
			</div>
			<div class="px-2.5 py-1.5">
				<p class="text-[10px] text-ink-muted uppercase">{t('metric.max')}</p>
				<p class="mt-0.5 flex h-4 items-center text-xs font-semibold text-ink tabular-nums">
					{#if showStatSkeleton}
						<SkeletonBox width="44px" height="12px" radius="4px" />
					{:else if med && med.max !== null}
						{formatMsNum(med.max)}<span class="ml-0.5 text-[10px] font-normal text-ink-muted">
							ms
						</span>
					{:else}
						—
					{/if}
				</p>
			</div>
			<div class="px-2.5 py-1.5">
				<p class="text-[10px] text-ink-muted uppercase">{t(probeTerms.shortLossHeaderKey)}</p>
				<p
					class="mt-0.5 flex h-4 items-center text-xs font-semibold tabular-nums {(loss?.average ??
						0) > 0
						? 'text-status-error'
						: 'text-ink'}"
				>
					{#if showStatSkeleton}
						<SkeletonBox width="32px" height="12px" radius="4px" />
					{:else if loss}
						{formatPercent(loss.average)}
					{:else}
						—
					{/if}
				</p>
			</div>
		</div>
	{/if}

	<!-- Probe + Range tabs -->
	<div class="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle">
		{#if sourceTabItems.length > 0}
			<Tabs
				items={sourceTabItems}
				value={activeSource}
				onChange={(id: string) => {
					userSource = id;
					appStore.getState().setPreferredSource(id);
				}}
				ariaLabel="Preview probe source"
				bordered={false}
				compact
			/>
		{/if}
		<Tabs
			items={RANGES}
			value={selectedRange}
			onChange={(id: string) => appStore.getState().setPreferredRange(id as SmokepingRange)}
			ariaLabel="Preview time range"
			bordered={false}
			compact
		/>
	</div>

	<!-- Live uPlot chart -->
	<div class="rounded border border-line-subtle bg-surface-secondary/25 px-2.5 pt-2.5 pb-2">
		{#if error && !history}
			<div class="flex h-[260px] flex-col items-center justify-center gap-2 text-center">
				<p class="text-xs text-status-error">{error}</p>
				<button
					type="button"
					onclick={() => (reloadNonce += 1)}
					class="inline-flex items-center gap-1.5 rounded border border-line px-2 py-1 text-xs text-ink-secondary hover:bg-surface-hover hover:text-ink"
				>
					<Reload class="size-3" />
					{t('common.retry')}
				</button>
			</div>
		{:else}
			<Skeleton id="preview-chart" loading={loading && !history} label="Loading chart preview">
				<div
					class="relative h-[260px] w-full overflow-hidden transition-opacity duration-150 {loading
						? 'opacity-60'
						: 'opacity-100'}"
				>
					{#if history}
						<SmokepingChart
							{history}
							sources={targetSources}
							height={260}
							{yScale}
							probe={target?.probe}
						/>
					{:else}
						<div class="skullet-block h-full w-full rounded"></div>
					{/if}
				</div>
			</Skeleton>
		{/if}
	</div>
</div>
