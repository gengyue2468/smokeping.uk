<script lang="ts">
	import { Skeleton, SkeletonBox } from 'skullet/svelte';
	import { Reload } from 'svelte-radix';
	import SmokepingChart from '#lib/components/SmokepingChart.svelte';
	import Tabs, { type TabItem } from '#lib/components/Tabs.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import { HistoryLoader } from '#lib/utils/history-loader.svelte.js';
	import {
		SMOKEPING_RANGES as RANGES,
		collapseFade,
		formatMsNum,
		formatPercent
	} from '#lib/utils/ui.js';
	import {
		appState,
		appStore,
		getProbeTerms,
		i18n,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingStore,
		t,
		type SmokepingRange,
		type SmokepingSource
	} from '#lib';

	interface Props {
		targetId: string;
		initialSource?: string | null;
		onMetaChange?: (meta: { source: string; range: SmokepingRange }) => void;
	}

	let { targetId, initialSource = null, onMetaChange }: Props = $props();

	let userSource = $state<string | null>(null);
	let yScale = $state<'zero' | 'auto'>('zero');
	const loader = new HistoryLoader();
	const history = $derived(loader.history);
	const loading = $derived(loader.loading);
	const error = $derived(loader.error);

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

	loader.watch(() => ({
		target: targetId,
		sources: requestedSourceIds,
		range: selectedRange
	}));

	const primarySeries = $derived(
		activeSource !== 'all' && history
			? (history.series.find((s) => s.source === activeSource) ?? null)
			: null
	);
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
			{#each [{ label: t('metric.last'), val: med?.last ?? null }, { label: t('metric.avg'), val: med?.average ?? null }, { label: t('metric.max'), val: med?.max ?? null }] as stat (stat.label)}
				<div class="px-2.5 py-1.5">
					<p class="text-[10px] text-ink-muted uppercase">{stat.label}</p>
					<p class="mt-0.5 flex h-4 items-center text-xs font-semibold text-ink tabular-nums">
						{#if showStatSkeleton}
							<SkeletonBox width="44px" height="12px" radius="4px" />
						{:else if stat.val !== null}
							{formatMsNum(stat.val)}<span class="ml-0.5 text-[10px] font-normal text-ink-muted">
								ms
							</span>
						{:else}
							—
						{/if}
					</p>
				</div>
			{/each}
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
					onclick={() => loader.reload()}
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
