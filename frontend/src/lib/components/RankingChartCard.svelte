<script lang="ts">
	import { Skeleton } from 'skullet/svelte';
	import { ArrowTopRight, Reload } from 'svelte-radix';
	import SidePeekButton from '#lib/components/SidePeekButton.svelte';
	import SmokepingChart from '#lib/components/SmokepingChart.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import {
		i18n,
		isCancelError,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingApi,
		smokepingStore,
		t,
		targetHref,
		type SmokepingChartDef,
		type SmokepingChartEntry,
		type SmokepingHistory,
		type SmokepingRange,
		type SmokepingSource
	} from '#lib';

	interface Props {
		rank: number;
		entry: SmokepingChartEntry;
		chartDef: SmokepingChartDef | null;
		range: SmokepingRange;
		yScale: 'zero' | 'auto';
	}

	let { rank, entry, chartDef, range, yScale }: Props = $props();

	let history = $state<SmokepingHistory | null>(null);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let reloadNonce = $state(0);

	const target = $derived(smokepingStore.targetById.get(entry.target) ?? null);
	const source = $derived<SmokepingSource | null>(
		smokepingStore.sourceById.get(entry.source) ?? null
	);
	const chartSources = $derived<SmokepingSource[]>(source ? [source] : []);
	const href = $derived(targetHref(entry.target, { source: entry.source, range }));

	$effect(() => {
		void reloadNonce;
		void smokepingStore.refreshTick;
		const targetId = entry.target;
		const sourceId = entry.source;
		const currentRange = range;

		const controller = new AbortController();
		const tracked = smokepingStore.trackHistory();
		loading = true;
		error = null;

		smokepingApi
			.getHistory(
				{ target: targetId, sources: [sourceId], range: currentRange },
				{ signal: controller.signal }
			)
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

	function formatMsNum(value: number): string {
		if (value < 10) return value.toFixed(2);
		if (value < 100) return value.toFixed(1);
		return String(Math.round(value));
	}

	function formatPercent(value: number): string {
		if (value === 0) return '0%';
		return value >= 10 ? `${Math.round(value)}%` : `${value.toFixed(1)}%`;
	}

	function sourceBadgeStyle(color: string | null | undefined): string {
		if (!color) {
			return 'color: var(--text-secondary); background-color: var(--bg-tertiary);';
		}
		return `color: color-mix(in srgb, ${color} 38%, var(--text-primary)); background-color: color-mix(in srgb, ${color} 12%, var(--bg-tertiary));`;
	}

	function valueBadgeClass(metric: SmokepingChartDef['metric'] | undefined, value: number): string {
		if (metric === 'loss' && value >= 50) return 'bg-status-error-bg/70 text-status-error';
		if (metric === 'loss' && value > 0) return 'bg-status-warn-bg/60 text-status-warn';
		return 'bg-surface-tertiary text-ink-secondary';
	}
</script>

<article class="overflow-hidden rounded-md border border-line-subtle bg-surface-secondary/25">
	<!-- Card header -->
	<div
		class="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle bg-surface-secondary/50 px-3.5 py-2"
	>
		<div class="flex min-w-0 items-center gap-2.5">
			<span class="w-4 shrink-0 text-xs font-medium text-ink-muted tabular-nums">#{rank}</span>
			<a
				{href}
				class="inline-flex min-w-0 items-center text-[13px] font-medium text-ink transition-colors hover:underline"
			>
				<TargetLabel
					text={resolveTargetLabel(
						entry.target,
						target?.title ?? target?.menu ?? entry.target,
						i18n.locale
					)}
				/>
			</a>
			<span
				style={sourceBadgeStyle(source?.color)}
				class="inline-flex shrink-0 items-center rounded-sm px-1.5 py-0.5 text-[11px] leading-none whitespace-nowrap"
			>
				{resolveSourceLabel(source ?? entry.source, i18n.locale)}
			</span>
		</div>

		<div class="flex shrink-0 items-center gap-2">
			<SidePeekButton targetId={entry.target} source={entry.source} revealOnGroupHover={false} />
			<span
				class="inline-flex rounded-sm px-1.5 py-0.5 text-[11px] font-medium tabular-nums {valueBadgeClass(
					chartDef?.metric,
					entry.value
				)}"
			>
				{#if chartDef?.unit === 'percent'}
					{formatPercent(entry.value)}
				{:else}
					{formatMsNum(entry.value)}<span class="ml-0.5 text-[10px] font-normal opacity-75">
						ms
					</span>
				{/if}
			</span>

			<Tooltip text={t('common.openInNewTab')} side="top">
				{#snippet trigger({ props })}
					<a
						{...props}
						{href}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={t('common.openInNewTab')}
						class="flex size-6 items-center justify-center rounded text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink active:scale-95"
					>
						<ArrowTopRight class="size-3.5" />
					</a>
				{/snippet}
			</Tooltip>
		</div>
	</div>

	<!-- Chart body -->
	<div class="px-3 pt-2.5 pb-2">
		{#if error && !history}
			<div class="flex h-[220px] flex-col items-center justify-center gap-2 text-center">
				<p class="text-xs text-status-error">{error}</p>
				<button
					type="button"
					onclick={() => (reloadNonce += 1)}
					class="inline-flex items-center gap-1.5 rounded border border-line px-2.5 py-1 text-xs text-ink-secondary hover:bg-surface-hover hover:text-ink"
				>
					<Reload class="size-3" />
					{t('common.retry')}
				</button>
			</div>
		{:else}
			<Skeleton id="rank-chart-{rank}" loading={loading && !history} label="Loading chart">
				<div
					class="relative h-[220px] w-full overflow-hidden transition-opacity duration-150 {loading
						? 'opacity-60'
						: 'opacity-100'}"
				>
					{#if history}
						<SmokepingChart
							{history}
							sources={chartSources}
							height={220}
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
</article>
