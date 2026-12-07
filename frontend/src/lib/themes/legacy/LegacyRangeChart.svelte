<script lang="ts">
	import SmokepingChart from '#lib/components/SmokepingChart.svelte';
	import {
		formatHktDateTime,
		getProbeTerms,
		i18n,
		isCancelError,
		resolveSourceLabel,
		smokepingApi,
		smokepingStore,
		t,
		type SmokepingHistory,
		type SmokepingRange,
		type SmokepingSource
	} from '#lib';

	interface Props {
		targetId: string;
		sources: SmokepingSource[];
		sourceIds: string[];
		range: SmokepingRange;
		heading: string;
		headingHref?: string;
		probe?: string | null;
		height?: number;
		yScale?: 'zero' | 'auto';
		showScaleToggle?: boolean;
		onScaleChange?: (next: 'zero' | 'auto') => void;
	}

	let {
		targetId,
		sources,
		sourceIds,
		range,
		heading,
		headingHref,
		probe = null,
		height = 230,
		yScale = 'zero',
		showScaleToggle = false,
		onScaleChange
	}: Props = $props();

	let history = $state<SmokepingHistory | null>(null);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let reloadNonce = $state(0);

	const target = $derived(smokepingStore.targetById.get(targetId) ?? null);
	const probeTerms = $derived(getProbeTerms(probe));

	const sourceById = $derived.by(() => {
		const map = new Map<string, SmokepingSource>();
		for (const s of sources) map.set(s.id, s);
		return map;
	});

	$effect(() => {
		void reloadNonce;
		void smokepingStore.refreshTick;
		const currentTarget = targetId;
		const reqSources = sourceIds;
		const currentRange = range;
		if (!currentTarget || reqSources.length === 0) return;

		const controller = new AbortController();
		const tracked = smokepingStore.trackHistory();
		loading = true;
		error = null;

		smokepingApi
			.getHistory(
				{ target: currentTarget, sources: reqSources, range: currentRange },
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

	function fmtMs(val: number | null | undefined): string {
		if (val === null || val === undefined || Number.isNaN(val)) return '  —  ';
		if (val < 10) return `${val.toFixed(2)} ms`;
		if (val < 100) return `${val.toFixed(1)} ms`;
		return `${Math.round(val)} ms`;
	}

	function fmtPct(val: number | null | undefined): string {
		if (val === null || val === undefined || Number.isNaN(val)) return ' — ';
		return `${val.toFixed(1)} %`;
	}

	function sourceColor(sourceId: string): string {
		return sourceById.get(sourceId)?.color ?? '#00aa00';
	}

	function sourceName(sourceId: string): string {
		const s = sourceById.get(sourceId);
		return resolveSourceLabel(s ?? sourceId, i18n.locale);
	}
</script>

<!-- Official SmokePing white .panel wrapping classic RRDtool bevelled graph -->
<div class="legacy-panel legacy-panel-body max-w-[760px]">
	<div class="legacy-rrd-frame">
		<!-- Centered RRDtool title + compact right controls -->
		<div class="relative mb-1 flex items-center justify-center px-16 text-center">
			{#if headingHref}
				<a
					href={headingHref}
					class="legacy-rrd-mono legacy-link truncate text-[12px] font-bold text-[#111111]"
				>
					{heading} ({range})
				</a>
			{:else}
				<span class="legacy-rrd-mono truncate text-[12px] font-bold text-[#111111]">
					{heading} ({range})
				</span>
			{/if}

			<div class="absolute right-0 flex items-center gap-1.5 text-[10px] text-[#555555]">
				{#if showScaleToggle && onScaleChange}
					<span>
						[
						<button
							type="button"
							onclick={() => onScaleChange('zero')}
							class="cursor-pointer {yScale === 'zero'
								? 'font-bold text-[#111111]'
								: 'legacy-link'}"
						>
							{t('chart.yScaleZero')}
						</button>
						|
						<button
							type="button"
							onclick={() => onScaleChange('auto')}
							class="cursor-pointer {yScale === 'auto'
								? 'font-bold text-[#111111]'
								: 'legacy-link'}"
						>
							{t('chart.yScaleAuto')}
						</button>
						]
					</span>
				{/if}
				<button type="button" onclick={() => (reloadNonce += 1)} class="legacy-link cursor-pointer">
					[{t('layout.refreshNow')}]
				</button>
			</div>
		</div>

		<!-- Plot area + vertical RRDTOOL / TOBI OETIKER watermark on right -->
		<div class="flex items-stretch gap-1">
			<div class="min-w-0 flex-1 bg-white">
				{#if error && !history}
					<div
						class="legacy-rrd-mono flex items-center justify-between px-3 py-6 text-xs text-[#991b1b]"
					>
						<span>{error}</span>
						<button
							type="button"
							onclick={() => (reloadNonce += 1)}
							class="legacy-link cursor-pointer"
						>
							[{t('common.retry')}]
						</button>
					</div>
				{:else if loading && !history}
					<div
						class="legacy-rrd-mono flex items-center justify-center text-xs text-[#666666]"
						style="height: {height}px;"
					>
						Loading...
					</div>
				{:else if history}
					<div class="relative {loading ? 'opacity-65' : ''}" style="height: {height}px;">
						<SmokepingChart {history} {sources} {height} {yScale} {probe} />
					</div>
				{/if}
			</div>

			<div class="legacy-rrd-watermark hidden shrink-0 items-center justify-center sm:flex">
				RRDTOOL / SMOKEPING
			</div>
		</div>

		<!-- Authentic RRDtool monospace legend & statistics block -->
		{#if history && history.series.length > 0}
			<div
				class="legacy-rrd-mono mt-1.5 space-y-0.5 px-1 text-[11px] leading-snug text-[#111111] tabular-nums"
			>
				{#each history.series as s (s.source)}
					{@const med = s.statistics.medianMs}
					{@const loss = s.statistics.lossPercent}
					<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
						<span class="inline-flex min-w-44 items-center gap-1.5">
							<span
								class="inline-block size-2.5 shrink-0 border border-[#111111]"
								style="background-color: {sourceColor(s.source)};"
							></span>
							<span>{t(probeTerms.medianLegendKey)} / {sourceName(s.source)}</span>
						</span>
						<div class="flex flex-wrap items-center gap-x-4 text-[#222222]">
							<span>{fmtMs(med?.average)} av md</span>
							<span class={(loss?.average ?? 0) > 0 ? 'font-bold text-[#991b1b]' : ''}>
								{fmtPct(loss?.average)} av ls
							</span>
							<span>{fmtMs(med?.stddev)} av sd</span>
							<span class="hidden sm:inline">{fmtMs(med?.min)} min</span>
							<span class="hidden sm:inline">{fmtMs(med?.max)} max</span>
						</div>
					</div>
				{/each}

				<div
					class="mt-1 flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10px] text-[#444444]"
				>
					<span>
						{probe ?? 'FPing'}{#if target}
							({t(probeTerms.countKey, { count: target.pings })}){/if}
					</span>
					<span>
						{formatHktDateTime(history.end, { seconds: true })}
					</span>
				</div>
			</div>
		{/if}
	</div>
</div>
