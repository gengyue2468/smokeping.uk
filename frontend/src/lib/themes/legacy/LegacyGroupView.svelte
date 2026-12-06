<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import LegacyRangeChart from '#lib/themes/legacy/LegacyRangeChart.svelte';
	import {
		getProbeTerms,
		i18n,
		resolveGroupLabel,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingStore,
		stripLabelPrefix,
		t,
		targetHref,
		type SidebarGroup,
		type SmokepingSample,
		type SmokepingSource
	} from '#lib';

	interface Props {
		groupId: string;
	}

	let { groupId }: Props = $props();

	let displayMode = $state<'table' | 'graphs'>('table');
	let yScale = $state<'zero' | 'auto'>('zero');

	const selectedSourceId = $derived(page.url.searchParams.get('source'));
	const containerTarget = $derived(smokepingStore.targetById.get(groupId) ?? null);

	const matchedGroups = $derived.by<SidebarGroup[]>(() =>
		smokepingStore.sidebarGroups.filter(
			(g) =>
				g.navId !== 'chart' &&
				(g.id === groupId || g.id.startsWith(`${groupId}.`) || g.navId === groupId)
		)
	);

	const totalTargets = $derived(matchedGroups.reduce((sum, g) => sum + g.items.length, 0));

	const visibleSources = $derived<SmokepingSource[]>(
		selectedSourceId
			? smokepingStore.probeSources.filter((s) => s.id === selectedSourceId)
			: smokepingStore.probeSources
	);

	const headingTitle = $derived(
		stripLabelPrefix(
			resolveGroupLabel(
				groupId,
				containerTarget?.title ?? containerTarget?.menu ?? groupId,
				i18n.locale
			)
		)
	);

	function setSource(id: string | null) {
		void goto(targetHref(groupId, { source: id }), { replaceState: true, noScroll: true });
	}

	function fmtMs(val: number | null | undefined): string {
		if (val === null || val === undefined || Number.isNaN(val)) return '—';
		if (val < 10) return `${val.toFixed(2)} ms`;
		if (val < 100) return `${val.toFixed(1)} ms`;
		return `${Math.round(val)} ms`;
	}

	function fmtPct(val: number | null | undefined): string {
		if (val === null || val === undefined || Number.isNaN(val)) return '—';
		if (val === 0) return '0%';
		return val >= 10 ? `${Math.round(val)}%` : `${val.toFixed(1)}%`;
	}

	function cellStyle(sample: SmokepingSample | undefined): string {
		if (!sample || !sample.available || sample.stale) return 'color: var(--legacy-muted);';
		const loss = sample.lossPercent ?? 0;
		if (loss >= 50)
			return 'background-color: var(--legacy-err-bg); color: var(--legacy-err-text); font-weight: 600;';
		if (loss > 0) return 'background-color: var(--legacy-warn-bg); color: var(--legacy-warn-text);';
		return '';
	}
</script>

<div class="max-w-6xl space-y-4">
	<div class="flex flex-wrap items-baseline justify-between gap-2 pb-1">
		<h1>{headingTitle}</h1>
		<span class="text-xs text-[var(--legacy-muted)]">
			{t('common.targetsCount', { count: totalTargets })}
		</span>
	</div>

	<div class="legacy-panel flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
		<div class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
			<span class="mr-1 font-semibold text-[var(--legacy-muted)]">{t('common.probe')}:</span>
			<button
				type="button"
				onclick={() => setSource(null)}
				class="cursor-pointer {!selectedSourceId
					? 'font-bold text-[var(--legacy-text)] underline'
					: 'legacy-link'}"
			>
				[{t('common.allProbes')}]
			</button>
			{#each smokepingStore.probeSources as src (src.id)}
				<button
					type="button"
					onclick={() => setSource(src.id)}
					class="cursor-pointer {selectedSourceId === src.id
						? 'font-bold text-[var(--legacy-text)] underline'
						: 'legacy-link'}"
				>
					[{resolveSourceLabel(src, i18n.locale)}]
				</button>
			{/each}
		</div>

		<div class="flex items-center gap-2 text-[11px] text-[var(--legacy-muted)]">
			<span>
				[
				<button
					type="button"
					onclick={() => (displayMode = 'table')}
					class="cursor-pointer {displayMode === 'table'
						? 'font-bold text-[var(--legacy-text)]'
						: 'legacy-link'}"
				>
					{t('legacy.overview')}
				</button>
				|
				<button
					type="button"
					onclick={() => (displayMode = 'graphs')}
					class="cursor-pointer {displayMode === 'graphs'
						? 'font-bold text-[var(--legacy-text)]'
						: 'legacy-link'}"
				>
					{t('legacy.details')} (10h)
				</button>
				]
			</span>
		</div>
	</div>

	{#if displayMode === 'table'}
		<div class="space-y-4">
			{#each matchedGroups as group (group.id)}
				<div class="legacy-panel">
					{#if matchedGroups.length > 1}
						<div class="legacy-panel-heading">
							<a
								href={targetHref(group.id, { source: selectedSourceId })}
								class="legacy-link legacy-panel-heading-title"
							>
								{stripLabelPrefix(resolveGroupLabel(group.id, group.label, i18n.locale))}
							</a>
							<span class="text-[11px] text-[var(--legacy-muted)]">{group.items.length}</span>
						</div>
					{/if}

					<div class="legacy-panel-body overflow-x-auto">
						<table class="legacy-table tabular-nums">
							<thead>
								<tr>
									<th class="text-left">{t('common.target')}</th>
									<th class="text-left">{t('target.propProbe')}</th>
									{#each visibleSources as src (src.id)}
										<th class="text-right">{resolveSourceLabel(src, i18n.locale)}</th>
									{/each}
								</tr>
							</thead>
							<tbody>
								{#each group.items as item (item.id)}
									{@const tid = item.targetId}
									<tr>
										<td class="text-left">
											{#if tid}
												<a
													href={targetHref(tid, { source: selectedSourceId })}
													class="legacy-link font-medium"
												>
													{stripLabelPrefix(resolveTargetLabel(tid, item.label, i18n.locale))}
												</a>
											{:else}
												{stripLabelPrefix(item.label)}
											{/if}
										</td>
										<td class="text-[var(--legacy-muted)]">{item.probe ?? '—'}</td>
										{#each visibleSources as src (src.id)}
											{@const sample = tid
												? smokepingStore.sampleMap.get(`${tid}::${src.id}`)
												: undefined}
											<td class="text-right font-mono" style={cellStyle(sample)}>
												{#if !sample || !sample.available}
													—
												{:else if (sample.lossPercent ?? 0) >= 100}
													{t(getProbeTerms(item.probe).fullLossKey, { pct: 100 })}
												{:else}
													{fmtMs(sample.medianMs)}{#if (sample.lossPercent ?? 0) > 0}
														({fmtPct(sample.lossPercent)})
													{/if}
												{/if}
											</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			{/each}
		</div>
	{:else}
		<!-- Classic SmokePing stacked overview graphs for each target in this group -->
		<div class="space-y-4">
			{#each matchedGroups as group (group.id)}
				{#if matchedGroups.length > 1}
					<h2 class="px-0.5 text-sm font-medium text-[var(--legacy-text)]">
						{stripLabelPrefix(resolveGroupLabel(group.id, group.label, i18n.locale))}
					</h2>
				{/if}

				{#each group.items as item (item.id)}
					{#if item.targetId}
						{@const tid = item.targetId}
						{@const targetMeta = smokepingStore.targetById.get(tid)}
						{@const itemSources = (targetMeta?.sources ?? [])
							.map((id) => smokepingStore.sourceById.get(id))
							.filter((s): s is SmokepingSource => s !== undefined)}
						{@const reqSources =
							selectedSourceId && itemSources.some((s) => s.id === selectedSourceId)
								? [selectedSourceId]
								: itemSources.map((s) => s.id)}
						{#if reqSources.length > 0}
							<LegacyRangeChart
								targetId={tid}
								sources={itemSources}
								sourceIds={reqSources}
								range="10h"
								heading={stripLabelPrefix(resolveTargetLabel(tid, item.label, i18n.locale))}
								headingHref={targetHref(tid, { source: selectedSourceId })}
								probe={item.probe}
								height={200}
								{yScale}
								showScaleToggle
								onScaleChange={(next) => (yScale = next)}
							/>
						{/if}
					{/if}
				{/each}
			{/each}
		</div>
	{/if}
</div>
