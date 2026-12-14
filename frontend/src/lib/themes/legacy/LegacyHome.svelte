<script lang="ts">
	import { page } from '$app/state';
	import {
		chartHref,
		getProbeTerms,
		groupHref,
		i18n,
		resolveChartLabel,
		resolveGroupLabel,
		resolveSourceLabel,
		resolveTargetLabel,
		siteConfig,
		smokepingStore,
		stripLabelPrefix,
		t,
		targetHref,
		type SmokepingSample,
		type SmokepingSource
	} from '#lib';
	import { computeHomeKpi, computeRankings } from '#lib/themes/modern/home-data.js';
	import { formatMs as fmtMs, formatPercent as fmtPct } from '#lib/utils/ui.js';

	const selectedSourceId = $derived(page.url.searchParams.get('source'));

	const visibleSources = $derived<SmokepingSource[]>(
		selectedSourceId
			? smokepingStore.probeSources.filter((s) => s.id === selectedSourceId)
			: smokepingStore.probeSources
	);

	const targetGroups = $derived(smokepingStore.sidebarGroups.filter((g) => g.navId !== 'chart'));

	const stats = $derived.by(() => {
		const kpi = computeHomeKpi(
			smokepingStore.manifest,
			smokepingStore.summary,
			smokepingStore.navItems,
			visibleSources.length,
			selectedSourceId,
			i18n.locale
		);
		if (!kpi) return null;
		return {
			targetCount: kpi.targetCount,
			availableCount: kpi.activeProbes,
			totalChecks: kpi.totalProbes,
			medianMs: kpi.globalMedianMs,
			lossAlerts: kpi.lossAlertCount
		};
	});

	const rankings = $derived(
		computeRankings(smokepingStore.manifest, smokepingStore.summary, selectedSourceId) ?? []
	);

	function setSource(id: string | null) {
		const url = new URL(page.url.href);
		if (id) url.searchParams.set('source', id);
		else url.searchParams.delete('source');
		window.location.assign(`${url.pathname}${url.search}`);
	}

	function cellStyle(sample: SmokepingSample | undefined): string {
		if (!sample || !sample.available || sample.stale) return 'color: var(--legacy-muted);';
		const loss = sample.lossPercent ?? 0;
		if (loss >= 50)
			return 'background-color: var(--legacy-err-bg); color: var(--legacy-err-text); font-weight: 600;';
		if (loss > 0) return 'background-color: var(--legacy-warn-bg); color: var(--legacy-warn-text);';
		return '';
	}

	function targetTitle(targetId: string): string {
		const raw =
			smokepingStore.targetById.get(targetId)?.menu ?? targetId.split('.').pop() ?? targetId;
		return stripLabelPrefix(resolveTargetLabel(targetId, raw, i18n.locale));
	}

	function sourceLabel(sourceId: string): string {
		const s = smokepingStore.sourceById.get(sourceId);
		return resolveSourceLabel(s ?? sourceId, i18n.locale);
	}
</script>

<div class="max-w-6xl space-y-5">
	<div class="pb-1">
		<h1>{siteConfig.title}</h1>
		{#if stats}
			<p class="mt-1 text-xs text-[var(--legacy-muted)] tabular-nums">
				{t('home.kpiTargets')}:
				<strong class="text-[var(--legacy-text)]">{stats.targetCount}</strong>
				| {t('home.kpiActiveChecks')}:
				<strong class="text-[var(--legacy-text)]">
					{stats.availableCount}/{stats.totalChecks}
				</strong>
				| {t('home.kpiMedianRtt')}:
				<strong class="text-[var(--legacy-text)]">{fmtMs(stats.medianMs)}</strong>
				| {t('home.kpiLossAlerts')}:
				<strong
					class={stats.lossAlerts > 0
						? 'text-[var(--legacy-err-text)]'
						: 'text-[var(--legacy-text)]'}
				>
					{stats.lossAlerts}
				</strong>
			</p>
		{/if}
	</div>

	<!-- Classic bracketed probe filter -->
	{#if smokepingStore.probeSources.length > 0}
		<div class="legacy-panel px-2.5 py-1.5 text-xs">
			<span class="mr-2 font-semibold text-[var(--legacy-muted)]">{t('common.probe')}:</span>
			<span class="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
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
			</span>
		</div>
	{/if}

	<!-- Top Rankings -->
	{#if rankings.length > 0}
		<section class="space-y-2">
			<h2 class="px-0.5 text-sm font-medium text-[var(--legacy-text)]">
				{t('home.rankings')}
			</h2>
			<div class="grid grid-cols-1 gap-3 lg:grid-cols-2">
				{#each rankings as card (card.def.id)}
					{@const title = resolveChartLabel(
						card.def.id,
						card.def.title ?? card.def.menu ?? card.def.id,
						i18n.locale
					)}
					<div class="legacy-panel min-w-0">
						<div class="legacy-panel-heading">
							<a
								href={chartHref(card.def.id, { source: selectedSourceId })}
								class="legacy-link legacy-panel-heading-title"
							>
								{title}
							</a>
							<span class="text-[11px] text-[var(--legacy-muted)]">Top {card.def.limit}</span>
						</div>

						{#if card.entries.length === 0}
							<p class="px-2.5 py-2 text-xs text-[var(--legacy-muted)]">{t('common.noEntries')}</p>
						{:else}
							<div class="overflow-x-auto overscroll-x-contain">
								<table class="legacy-table border-0">
									<tbody class="tabular-nums">
										{#each card.entries as entry, idx (`${card.def.id}-${entry.target}-${entry.source}`)}
											<tr>
												<td class="w-6 text-right text-[var(--legacy-muted)]">{idx + 1}</td>
												<td>
													<a
														href={targetHref(entry.target, { source: entry.source })}
														class="legacy-link"
													>
														{targetTitle(entry.target)}
													</a>
												</td>
												<td class="text-[var(--legacy-muted)]">{sourceLabel(entry.source)}</td>
												<td
													class="text-right font-mono font-semibold"
													style={card.def.metric === 'loss' && entry.value > 0
														? 'color: var(--legacy-err-text);'
														: ''}
												>
													{card.def.unit === 'ms' ? fmtMs(entry.value) : fmtPct(entry.value)}
												</td>
											</tr>
										{/each}
									</tbody>
								</table>
							</div>
						{/if}
					</div>
				{/each}
			</div>
		</section>
	{/if}

	<!-- Live Latency Matrix -->
	{#if targetGroups.length > 0}
		<section class="space-y-3">
			<h2 class="px-0.5 text-sm font-medium text-[var(--legacy-text)]">
				{t('home.liveLatencyMatrix')}
			</h2>

			{#each targetGroups as group (group.id)}
				{@const groupTitle = stripLabelPrefix(
					resolveGroupLabel(group.id, group.label, i18n.locale)
				)}
				<div class="legacy-panel">
					<div class="legacy-panel-heading">
						<a
							href={groupHref(group.id, { source: selectedSourceId })}
							class="legacy-link legacy-panel-heading-title"
						>
							{groupTitle}
						</a>
						<span class="text-[11px] text-[var(--legacy-muted)]">
							{t('common.targetsCount', { count: group.items.length })}
						</span>
					</div>

					<div class="legacy-panel-body overflow-x-auto overscroll-x-contain">
						<table class="legacy-table tabular-nums">
							<thead>
								<tr>
									<th class="text-left">{t('common.target')}</th>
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
		</section>
	{/if}
</div>
