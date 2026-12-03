<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Skeleton, SkeletonBox } from 'skullet/svelte';
	import { Check, ExternalLink, Link2, Reload } from 'svelte-radix';
	import SmokepingChart from '#lib/components/SmokepingChart.svelte';
	import Tabs, { type TabItem } from '#lib/components/Tabs.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import {
		formatHktDateTime,
		getProbeTerms,
		isCancelError,
		preferences,
		smokepingApi,
		smokepingStore,
		t,
		targetHref,
		toast,
		type SmokepingHistory,
		type SmokepingHistorySeries,
		type SmokepingRange,
		type SmokepingSource
	} from '#lib';

	interface Props {
		targetId: string;
	}

	let { targetId }: Props = $props();

	const RANGES: Array<{ id: SmokepingRange; label: string }> = [
		{ id: '3h', label: '3h' },
		{ id: '10h', label: '10h' },
		{ id: '30h', label: '30h' },
		{ id: '10d', label: '10d' },
		{ id: '360d', label: '360d' }
	];

	function isValidRange(val: string | null): val is SmokepingRange {
		return val === '3h' || val === '10h' || val === '30h' || val === '10d' || val === '360d';
	}

	let history = $state<SmokepingHistory | null>(null);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let reloadNonce = $state(0);
	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;
	let chartHeight = $state(360);
	let yScale = $state<'zero' | 'auto'>('zero');

	$effect(() => {
		const mq = window.matchMedia('(max-width: 639px)');
		const sync = (matches: boolean) => {
			chartHeight = matches ? 260 : 360;
		};
		sync(mq.matches);
		const onChange = (e: MediaQueryListEvent) => sync(e.matches);
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	});

	async function copyCurrentLink() {
		try {
			await navigator.clipboard.writeText(window.location.href);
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

	const target = $derived(smokepingStore.targetById.get(targetId) ?? null);
	const probeTerms = $derived(getProbeTerms(target?.probe));

	const targetSources = $derived.by<SmokepingSource[]>(() => {
		if (!target) return [];
		return target.sources
			.map((id) => smokepingStore.sourceById.get(id))
			.filter((s): s is SmokepingSource => s !== undefined);
	});

	const selectedRange = $derived<SmokepingRange>(
		isValidRange(page.url.searchParams.get('range'))
			? (page.url.searchParams.get('range') as SmokepingRange)
			: '3h'
	);

	const activeSource = $derived.by<string>(() => {
		const param = page.url.searchParams.get('source');
		if (param === 'all') return 'all';
		if (param && targetSources.some((s) => s.id === param)) return param;
		return targetSources[0]?.id ?? 'all';
	});

	const requestedSourceIds = $derived<string[]>(
		activeSource === 'all' ? targetSources.map((s) => s.id) : [activeSource]
	);

	function updateQuery(next: { source?: string; range?: SmokepingRange }) {
		const source = next.source ?? activeSource;
		const range = next.range ?? selectedRange;
		void goto(targetHref(targetId, { source, range }), { replace: true });
	}

	$effect(() => {
		void reloadNonce;
		void smokepingStore.refreshTick;
		const currentTarget = targetId;
		const sources = requestedSourceIds;
		const range = selectedRange;

		if (!currentTarget || sources.length === 0) return;

		const controller = new AbortController();
		loading = true;
		error = null;

		smokepingApi
			.getHistory(
				{
					target: currentTarget,
					sources,
					range
				},
				{ signal: controller.signal }
			)
			.then((data) => {
				history = data;
			})
			.catch((err: unknown) => {
				if (isCancelError(err)) return;
				error = err instanceof Error ? err.message : t('chart.loadFailed');
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					loading = false;
				}
			});

		return () => controller.abort();
	});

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

	function sourceName(sourceId: string): string {
		return smokepingStore.sourceById.get(sourceId)?.name ?? sourceId;
	}

	function sourceColor(sourceId: string): string {
		return smokepingStore.sourceById.get(sourceId)?.color ?? 'var(--text-muted)';
	}

	const sourceTabItems = $derived<TabItem[]>([
		...(targetSources.length > 1 ? [{ id: 'all', label: t('common.compareAll') }] : []),
		...targetSources.map((s) => ({ id: s.id, label: s.name }))
	]);

	const primarySeries = $derived(
		activeSource !== 'all' && history
			? (history.series.find((s) => s.source === activeSource) ?? null)
			: null
	);

	function computeP95(series: SmokepingHistorySeries | null): number | null {
		if (!series || series.rows.length === 0) return null;
		const vals: number[] = [];
		for (const row of series.rows) {
			const med = row[0];
			if (med !== null && !Number.isNaN(med)) vals.push(med);
		}
		if (vals.length === 0) return null;
		vals.sort((a, b) => a - b);
		const idx = Math.min(vals.length - 1, Math.ceil(0.95 * vals.length) - 1);
		return vals[idx];
	}

	const primaryP95 = $derived(computeP95(primarySeries));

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

	function formatTimestamp(unixSeconds: number | null | undefined): string {
		return formatHktDateTime(unixSeconds);
	}

	const activeSeriesForMeta = $derived(
		primarySeries ?? history?.series.find((s) => s.available) ?? null
	);

	const lastSampleUpdatedAt = $derived.by<number | null>(() => {
		if (activeSource !== 'all') {
			return smokepingStore.sampleMap.get(`${targetId}::${activeSource}`)?.updatedAt ?? null;
		}
		let latest: number | null = null;
		for (const src of targetSources) {
			const ts = smokepingStore.sampleMap.get(`${targetId}::${src.id}`)?.updatedAt ?? null;
			if (ts !== null && (latest === null || ts > latest)) latest = ts;
		}
		return latest;
	});

	const resolutionLabel = $derived.by<string>(() => {
		if (!activeSeriesForMeta) return '—';
		const stepText = formatStep(activeSeriesForMeta.step);
		if (
			activeSeriesForMeta.nativeStep &&
			activeSeriesForMeta.step !== activeSeriesForMeta.nativeStep
		) {
			return t('target.resolutionAggregated', {
				step: stepText,
				nativeStep: formatStep(activeSeriesForMeta.nativeStep)
			});
		}
		return t('target.resolutionNative', { step: stepText });
	});

	const samplesLabel = $derived.by<string>(() => {
		if (primarySeries) {
			const known = primarySeries.statistics.medianMs?.knownPoints ?? 0;
			return t('target.samplesPoints', {
				known,
				total: primarySeries.rows.length,
				range: selectedRange
			});
		}
		if (history) {
			const avail = history.series.filter((s) => s.available).length;
			return t('target.samplesProbes', {
				available: avail,
				total: history.series.length,
				range: selectedRange
			});
		}
		return '—';
	});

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
</script>

<div class="mx-auto {preferences.containerClass} space-y-5 pb-10">
	<!-- Single-line target header -->
	<section class="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
		<h1 class="min-w-0 max-w-full text-lg font-semibold tracking-tight text-ink">
			<TargetLabel text={target?.title ?? targetId} iconClass="size-4" class="max-w-full" />
		</h1>
		<div class="flex min-w-0 max-w-full items-center gap-2 text-xs text-ink-muted">
			{#if target?.probe}
				<span class="truncate">
					{target.probe}{#if target.lookup}{' / '}{target.lookup}{/if}
				</span>
			{/if}

			<div class="ml-1 flex items-center gap-0.5">
				<Tooltip text={copied ? t('common.copied') : t('common.copyLink')} side="bottom">
					{#snippet trigger({ props })}
						<button
							{...props}
							type="button"
							onclick={copyCurrentLink}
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
							href={targetHref(targetId, { source: activeSource, range: selectedRange })}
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
	</section>

	<!-- Unified metrics strip (single-source mode, fixed slot to prevent CLS) -->
	{#if activeSource !== 'all'}
		{@const med = primarySeries?.statistics.medianMs}
		{@const loss = primarySeries?.statistics.lossPercent}
		{@const showStatSkeleton = loading && !primarySeries}
		<section
			transition:collapseFade
			class="grid grid-cols-2 divide-x divide-y divide-line-subtle overflow-hidden rounded-md border border-line-subtle bg-surface-secondary/35 sm:grid-cols-4 lg:grid-cols-7 lg:divide-y-0"
		>
			<div class="px-3.5 py-2.5">
				<p class="text-[11px] text-ink-muted uppercase">Last</p>
				<p class="mt-1 flex h-5 items-center text-sm font-semibold text-ink tabular-nums">
					{#if showStatSkeleton}
						<SkeletonBox width="56px" height="14px" radius="4px" />
					{:else if med && med.last !== null}
						{formatMsNum(med.last)}<span class="ml-1 text-[11px] font-normal text-ink-muted">
							ms
						</span>
					{:else}
						—
					{/if}
				</p>
			</div>
			<div class="px-3.5 py-2.5">
				<p class="text-[11px] text-ink-muted uppercase">Average</p>
				<p class="mt-1 flex h-5 items-center text-sm font-semibold text-ink tabular-nums">
					{#if showStatSkeleton}
						<SkeletonBox width="56px" height="14px" radius="4px" />
					{:else if med && med.average !== null}
						{formatMsNum(med.average)}<span class="ml-1 text-[11px] font-normal text-ink-muted">
							ms
						</span>
					{:else}
						—
					{/if}
				</p>
			</div>
			<div class="px-3.5 py-2.5">
				<p class="text-[11px] text-ink-muted uppercase">P95</p>
				<p class="mt-1 flex h-5 items-center text-sm font-semibold text-ink tabular-nums">
					{#if showStatSkeleton}
						<SkeletonBox width="56px" height="14px" radius="4px" />
					{:else if primaryP95 !== null}
						{formatMsNum(primaryP95)}<span class="ml-1 text-[11px] font-normal text-ink-muted">
							ms
						</span>
					{:else}
						—
					{/if}
				</p>
			</div>
			<div class="px-3.5 py-2.5">
				<p class="text-[11px] text-ink-muted uppercase">Min</p>
				<p class="mt-1 flex h-5 items-center text-sm font-semibold text-ink tabular-nums">
					{#if showStatSkeleton}
						<SkeletonBox width="56px" height="14px" radius="4px" />
					{:else if med && med.min !== null}
						{formatMsNum(med.min)}<span class="ml-1 text-[11px] font-normal text-ink-muted">
							ms
						</span>
					{:else}
						—
					{/if}
				</p>
			</div>
			<div class="px-3.5 py-2.5">
				<p class="text-[11px] text-ink-muted uppercase">Max</p>
				<p class="mt-1 flex h-5 items-center text-sm font-semibold text-ink tabular-nums">
					{#if showStatSkeleton}
						<SkeletonBox width="56px" height="14px" radius="4px" />
					{:else if med && med.max !== null}
						{formatMsNum(med.max)}<span class="ml-1 text-[11px] font-normal text-ink-muted">
							ms
						</span>
					{:else}
						—
					{/if}
				</p>
			</div>
			<div class="px-3.5 py-2.5">
				<p class="text-[11px] text-ink-muted uppercase">Std Dev</p>
				<p class="mt-1 flex h-5 items-center text-sm font-semibold text-ink tabular-nums">
					{#if showStatSkeleton}
						<SkeletonBox width="56px" height="14px" radius="4px" />
					{:else if med && med.stddev !== null}
						{formatMsNum(med.stddev)}<span class="ml-1 text-[11px] font-normal text-ink-muted">
							ms
						</span>
					{:else}
						—
					{/if}
				</p>
			</div>
			<div class="px-3.5 py-2.5">
				<p class="text-[11px] text-ink-muted uppercase">{probeTerms.avgLossHeader}</p>
				<p
					class="mt-1 flex h-5 items-center text-sm font-semibold tabular-nums {(loss?.average ??
						0) > 0
						? 'text-notion-red'
						: 'text-ink'}"
				>
					{#if showStatSkeleton}
						<SkeletonBox width="40px" height="14px" radius="4px" />
					{:else if loss}
						{formatPercent(loss.average)}
					{:else}
						—
					{/if}
				</p>
			</div>
		</section>
	{/if}

	<!-- Chart section: tabs tightly coupled to chart -->
	<section class="space-y-3">
		<div
			class="flex flex-col gap-1.5 border-b border-line-subtle sm:flex-row sm:items-center sm:justify-between sm:gap-4"
		>
			{#if sourceTabItems.length > 0}
				<Tabs
					items={sourceTabItems}
					value={activeSource}
					onChange={(id: string) => updateQuery({ source: id })}
					ariaLabel="Probe source"
					bordered={false}
				/>
			{/if}

			<Tabs
				items={RANGES}
				value={selectedRange}
				onChange={(id: string) => updateQuery({ range: id as SmokepingRange })}
				ariaLabel="Time range"
				bordered={false}
				compact
			/>
		</div>

		<div class="rounded-md border border-line-subtle bg-surface-secondary/25 px-3 pt-3 pb-2.5">
			{#if error && !history}
				<div class="flex h-80 flex-col items-center justify-center gap-2.5 text-center">
					<p class="text-xs text-notion-red">{error}</p>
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
				<Skeleton id="target-chart" loading={loading && !history} label="Loading latency chart">
					<div
						class="relative w-full overflow-hidden transition-opacity duration-150 {loading
							? 'opacity-60'
							: 'opacity-100'}"
						style="height: {chartHeight}px;"
					>
						{#if history}
							<SmokepingChart
								{history}
								sources={targetSources}
								height={chartHeight}
								{yScale}
								probe={target?.probe}
							/>
						{:else}
							<div class="skullet-block h-full w-full rounded"></div>
						{/if}
					</div>
				</Skeleton>

				<!-- Quiet legend footer + Y-axis scale toggle -->
				<div
					class="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle px-1 pt-2 text-[11px] text-ink-muted"
				>
					{#if activeSource !== 'all'}
						<div class="flex flex-wrap items-center gap-3.5">
							<span class="inline-flex items-center gap-1.5">
								<span
									class="inline-block h-0.5 w-3 rounded-full"
									style="background-color: {sourceColor(activeSource)};"
								></span>
								{t(probeTerms.medianLegendKey)}
							</span>
							<span class="inline-flex items-center gap-1.5">
								<span class="inline-block h-2.5 w-3 rounded-xs bg-ink/20"></span>
								{t(probeTerms.spreadLegendKey, { count: history?.pings ?? target?.pings ?? 20 })}
							</span>
							<span class="inline-flex items-center gap-1.5">
								<span class="inline-block h-2.5 w-2 rounded-xs bg-notion-red/50"></span>
								{t(probeTerms.lossLegendKey)}
							</span>
						</div>
					{:else}
						<div class="flex flex-wrap items-center gap-3">
							{#each targetSources as src (src.id)}
								<span class="inline-flex items-center gap-1.5">
									<span
										class="inline-block h-0.5 w-3 rounded-full"
										style="background-color: {src.color ?? 'var(--text-muted)'};"
									></span>
									{src.name}
								</span>
							{/each}
						</div>
					{/if}

					<div class="flex items-center gap-3">
						<span class="hidden md:inline">{t('chart.dragHint')}</span>
						<div
							role="group"
							aria-label={t('chart.yScaleLabel')}
							class="inline-flex items-center rounded border border-line-subtle bg-surface p-0.5"
						>
							<button
								type="button"
								onclick={() => (yScale = 'zero')}
								aria-pressed={yScale === 'zero'}
								class="rounded-xs px-1.5 py-0.5 text-[11px] leading-none transition-colors {yScale ===
								'zero'
									? 'bg-notion-blue-bg font-medium text-accent'
									: 'text-ink-muted hover:text-ink'}"
							>
								0-base
							</button>
							<button
								type="button"
								onclick={() => (yScale = 'auto')}
								aria-pressed={yScale === 'auto'}
								class="rounded-xs px-1.5 py-0.5 text-[11px] leading-none transition-colors {yScale ===
								'auto'
									? 'bg-notion-blue-bg font-medium text-accent'
									: 'text-ink-muted hover:text-ink'}"
							>
								Auto
							</button>
						</div>
					</div>
				</div>
			{/if}
		</div>
	</section>

	<!-- Multi-source comparison table -->
	{#if activeSource === 'all' && history && history.series.length > 1}
		<section transition:collapseFade class="overflow-hidden rounded-md border border-line-subtle">
			<div class="overflow-x-auto">
				<table class="w-full border-collapse text-xs">
					<thead>
						<tr
							class="border-b border-line-subtle bg-surface-secondary/60 text-[11px] text-ink-muted"
						>
							<th class="px-3.5 py-2 text-left font-medium">{t('common.probe')}</th>
							<th class="px-2.5 py-2 text-right font-medium">Last</th>
							<th class="px-2.5 py-2 text-right font-medium">Average</th>
							<th class="px-2.5 py-2 text-right font-medium">P95</th>
							<th class="px-2.5 py-2 text-right font-medium">Min</th>
							<th class="px-2.5 py-2 text-right font-medium">Max</th>
							<th class="px-2.5 py-2 text-right font-medium">Std Dev</th>
							<th class="px-3.5 py-2 text-right font-medium">
								{probeTerms.avgLossHeader}
							</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-line-subtle tabular-nums">
						{#each history.series as s (s.source)}
							{@const med = s.statistics.medianMs}
							{@const loss = s.statistics.lossPercent}
							{@const p95 = computeP95(s)}
							<tr class="transition-colors hover:bg-surface-hover/60">
								<td class="px-3.5 py-2">
									<button
										type="button"
										onclick={() => updateQuery({ source: s.source })}
										class="inline-flex items-center gap-2 text-left text-ink hover:underline"
									>
										<span
											class="size-1.5 rounded-full"
											style="background-color: {sourceColor(s.source)};"
										></span>
										{sourceName(s.source)}
									</button>
								</td>
								<td class="px-2.5 py-2 text-right text-ink">
									{#if med && med.last !== null}
										{formatMsNum(med.last)}<span class="ml-0.5 text-[10px] text-ink-muted">ms</span>
									{:else}
										—
									{/if}
								</td>
								<td class="px-2.5 py-2 text-right text-ink">
									{#if med && med.average !== null}
										{formatMsNum(med.average)}<span class="ml-0.5 text-[10px] text-ink-muted">
											ms
										</span>
									{:else}
										—
									{/if}
								</td>
								<td class="px-2.5 py-2 text-right text-ink-secondary">
									{#if p95 !== null}
										{formatMsNum(p95)}<span class="ml-0.5 text-[10px] text-ink-muted">ms</span>
									{:else}
										—
									{/if}
								</td>
								<td class="px-2.5 py-2 text-right text-ink-secondary">
									{#if med && med.min !== null}
										{formatMsNum(med.min)}<span class="ml-0.5 text-[10px] text-ink-muted">ms</span>
									{:else}
										—
									{/if}
								</td>
								<td class="px-2.5 py-2 text-right text-ink-secondary">
									{#if med && med.max !== null}
										{formatMsNum(med.max)}<span class="ml-0.5 text-[10px] text-ink-muted">ms</span>
									{:else}
										—
									{/if}
								</td>
								<td class="px-2.5 py-2 text-right text-ink-secondary">
									{#if med && med.stddev !== null}
										{formatMsNum(med.stddev)}<span class="ml-0.5 text-[10px] text-ink-muted">
											ms
										</span>
									{:else}
										—
									{/if}
								</td>
								<td class="px-3.5 py-2 text-right">
									<span
										class={(loss?.average ?? 0) >= 50
											? 'rounded-sm bg-notion-red-bg/70 px-1.5 py-0.5 text-notion-red'
											: (loss?.average ?? 0) > 0
												? 'rounded-sm bg-notion-orange-bg/60 px-1.5 py-0.5 text-notion-orange'
												: 'text-ink-secondary'}
									>
										{formatPercent(loss?.average)}
									</span>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}

	<!-- Frameless Notion-style target properties -->
	{#if target}
		<section class="border-t border-line-subtle pt-4">
			<dl class="grid grid-cols-1 gap-x-8 gap-y-2 text-xs sm:grid-cols-2">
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
						{t(probeTerms.countKey, { count: target.pings })}
					</dd>
				</div>

				<div class="flex items-baseline gap-3">
					<dt class="w-24 shrink-0 text-ink-muted">{t('target.propResolution')}</dt>
					<dd class="text-ink tabular-nums">{resolutionLabel}</dd>
				</div>

				<div class="flex items-baseline gap-3">
					<dt class="w-24 shrink-0 text-ink-muted">{t('target.propSamples')}</dt>
					<dd class="text-ink tabular-nums">{samplesLabel}</dd>
				</div>

				<div class="flex items-baseline gap-3">
					<dt class="w-24 shrink-0 text-ink-muted">{t('target.propSources')}</dt>
					<dd class="text-ink tabular-nums">
						{t('common.probesCount', { count: targetSources.length })}
					</dd>
				</div>

				<div class="flex items-baseline gap-3">
					<dt class="w-24 shrink-0 text-ink-muted">{t('target.propLastSample')}</dt>
					<dd class="text-ink tabular-nums">{formatTimestamp(lastSampleUpdatedAt)}</dd>
				</div>

				{#if target.remark}
					<div class="flex items-baseline gap-3 sm:col-span-2">
						<dt class="w-24 shrink-0 text-ink-muted">{t('target.propRemark')}</dt>
						<dd class="text-ink-secondary">{target.remark}</dd>
					</div>
				{/if}
			</dl>
		</section>
	{/if}
</div>
