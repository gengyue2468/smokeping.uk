<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import LegacyRangeChart from '#lib/themes/legacy/LegacyRangeChart.svelte';
	import {
		appState,
		appStore,
		getProbeTerms,
		i18n,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingStore,
		stripLabelPrefix,
		t,
		targetHref,
		type SmokepingRange,
		type SmokepingSource
	} from '#lib';

	interface Props {
		targetId: string;
	}

	let { targetId }: Props = $props();

	const RANGES: SmokepingRange[] = ['3h', '10h', '30h', '10d', '360d'];

	function isValidRange(val: string | null): val is SmokepingRange {
		return val === '3h' || val === '10h' || val === '30h' || val === '10d' || val === '360d';
	}

	let viewMode = $state<'stacked' | SmokepingRange>('stacked');
	let yScale = $state<'zero' | 'auto'>('zero');

	// If URL explicitly has a range param, show that range; otherwise default to classic stacked view
	$effect(() => {
		const param = page.url.searchParams.get('range');
		if (isValidRange(param)) {
			viewMode = param;
		}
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
		const urlParam = page.url.searchParams.get('source');
		if (urlParam === 'all') {
			return targetSources.length > 1 ? 'all' : (targetSources[0]?.id ?? 'all');
		}
		if (urlParam && targetSources.some((s) => s.id === urlParam)) {
			return urlParam;
		}
		const preferred = appState.state.preferredSource;
		if (preferred === 'all') {
			return targetSources.length > 1 ? 'all' : (targetSources[0]?.id ?? 'all');
		}
		if (preferred && targetSources.some((s) => s.id === preferred)) {
			return preferred;
		}
		return targetSources.length > 1 ? 'all' : (targetSources[0]?.id ?? 'all');
	});

	const requestedSourceIds = $derived<string[]>(
		activeSource === 'all' ? targetSources.map((s) => s.id) : [activeSource]
	);

	const detailRanges = $derived.by<Array<{ range: SmokepingRange; title: string }>>(() => {
		const configured = smokepingStore.manifest?.presentation.detailRanges ?? [];
		const valid = configured.filter((r): r is { range: SmokepingRange; title: string } =>
			isValidRange(r.range)
		);
		if (valid.length > 0) return valid;
		return [
			{ range: '3h', title: 'Last 3 Hours' },
			{ range: '30h', title: 'Last 30 Hours' },
			{ range: '10d', title: 'Last 10 Days' },
			{ range: '360d', title: 'Last 360 Days' }
		];
	});

	$effect(() => {
		const id = targetId;
		const mode = viewMode;
		const requested = page.url.searchParams.get('source');
		const preferred = appState.state.preferredSource;
		return smokepingStore.registerHistoryPlan((manifest) => {
			const target = manifest.targets.find((item) => item.id === id);
			if (!target) return [];
			const available = target.sources.filter((source) =>
				manifest.sources.some((item) => item.id === source)
			);
			const choice =
				requested === 'all'
					? 'all'
					: requested && available.includes(requested)
						? requested
						: preferred === 'all'
							? 'all'
							: available.includes(preferred)
								? preferred
								: 'all';
			const sources = choice === 'all' ? available : [choice];
			if (!sources.length) return [];
			const configured = manifest.presentation.detailRanges.filter((item) =>
				isValidRange(item.range)
			);
			const ranges: SmokepingRange[] =
				mode === 'stacked'
					? configured.length
						? configured.map((item) => item.range)
						: ['3h', '30h', '10d', '360d']
					: [mode];
			return ranges.map((range) => ({ target: id, sources, range }));
		});
	});

	function selectSource(next: string) {
		appStore.getState().setPreferredSource(next);
		const rangeParam = viewMode === 'stacked' ? null : viewMode;
		void goto(targetHref(targetId, { source: next, range: rangeParam }), { replace: true });
	}

	function selectViewMode(next: 'stacked' | SmokepingRange) {
		viewMode = next;
		if (next !== 'stacked') {
			appStore.getState().setPreferredRange(next);
		}
		void goto(
			targetHref(targetId, {
				source: activeSource,
				range: next === 'stacked' ? null : next
			}),
			{ replace: true }
		);
	}

	const headingTitle = $derived(
		stripLabelPrefix(
			resolveTargetLabel(targetId, target?.title ?? target?.menu ?? targetId, i18n.locale)
		)
	);
</script>

<div class="max-w-5xl space-y-4">
	<div class="pb-1">
		<h1>{headingTitle}</h1>
		{#if target}
			<p class="mt-1 text-xs text-[var(--legacy-muted)]">
				{target.probe ?? 'FPing'}{#if target.lookup}
					/ {target.lookup}{/if}
				| {target.step}s | {t(probeTerms.countKey, { count: target.pings })}
			</p>
		{/if}
	</div>

	<!-- Classic bracketed controls: probe + range + y-scale -->
	<div class="legacy-panel space-y-1.5 px-2.5 py-2 text-xs">
		{#if targetSources.length > 1}
			<div class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
				<span class="mr-1 font-semibold text-[var(--legacy-muted)]">{t('common.probe')}:</span>
				<button
					type="button"
					onclick={() => selectSource('all')}
					class="cursor-pointer {activeSource === 'all'
						? 'font-bold text-[var(--legacy-text)] underline'
						: 'legacy-link'}"
				>
					[{t('common.compareAll')}]
				</button>
				{#each targetSources as src (src.id)}
					<button
						type="button"
						onclick={() => selectSource(src.id)}
						class="cursor-pointer {activeSource === src.id
							? 'font-bold text-[var(--legacy-text)] underline'
							: 'legacy-link'}"
					>
						[{resolveSourceLabel(src, i18n.locale)}]
					</button>
				{/each}
			</div>
		{/if}

		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
				<span class="mr-1 font-semibold text-[var(--legacy-muted)]">{t('chart.hoverRange')}:</span>
				<button
					type="button"
					onclick={() => selectViewMode('stacked')}
					class="cursor-pointer {viewMode === 'stacked'
						? 'font-bold text-[var(--legacy-text)] underline'
						: 'legacy-link'}"
				>
					[{t('legacy.stacked')}]
				</button>
				{#each RANGES as r (r)}
					<button
						type="button"
						onclick={() => selectViewMode(r)}
						class="cursor-pointer {viewMode === r
							? 'font-bold text-[var(--legacy-text)] underline'
							: 'legacy-link'}"
					>
						[{r}]
					</button>
				{/each}
			</div>

			<div class="text-[11px] text-[var(--legacy-muted)]">
				{t('chart.yScaleLabel')}: [
				<button
					type="button"
					onclick={() => (yScale = 'zero')}
					class="cursor-pointer {yScale === 'zero'
						? 'font-bold text-[var(--legacy-text)]'
						: 'legacy-link'}"
				>
					{t('chart.yScaleZero')}
				</button>
				|
				<button
					type="button"
					onclick={() => (yScale = 'auto')}
					class="cursor-pointer {yScale === 'auto'
						? 'font-bold text-[var(--legacy-text)]'
						: 'legacy-link'}"
				>
					{t('chart.yScaleAuto')}
				</button>
				]
			</div>
		</div>
	</div>

	<!-- Classic stacked multi-range SmokePing graphs OR single focused graph -->
	{#if viewMode === 'stacked'}
		<div class="space-y-4">
			{#each detailRanges as dr (dr.range)}
				<LegacyRangeChart
					{targetId}
					sources={targetSources}
					sourceIds={requestedSourceIds}
					range={dr.range}
					heading={dr.title}
					probe={target?.probe}
					height={220}
					{yScale}
				/>
			{/each}
		</div>
	{:else}
		<LegacyRangeChart
			{targetId}
			sources={targetSources}
			sourceIds={requestedSourceIds}
			range={viewMode}
			heading={`${headingTitle} — ${viewMode}`}
			probe={target?.probe}
			height={320}
			{yScale}
		/>
	{/if}

	<!-- Classic target metadata table -->
	{#if target}
		<table class="legacy-table">
			<tbody>
				<tr>
					<th class="w-32 text-left">{t('target.propProbe')}</th>
					<td class="whitespace-normal">
						{target.probe ?? 'FPing'}{#if target.lookup}
							/ {target.lookup}{/if}
					</td>
				</tr>
				<tr>
					<th class="text-left">{t('target.propInterval')}</th>
					<td>{target.step}s / {t(probeTerms.countKey, { count: target.pings })}</td>
				</tr>
				<tr>
					<th class="text-left">{t('target.propSources')}</th>
					<td class="whitespace-normal">
						{targetSources.map((s) => resolveSourceLabel(s, i18n.locale)).join(', ') || '—'}
					</td>
				</tr>
				{#if target.remark}
					<tr>
						<th class="text-left">{t('target.propRemark')}</th>
						<td class="whitespace-normal">{target.remark}</td>
					</tr>
				{/if}
			</tbody>
		</table>
	{/if}
</div>
