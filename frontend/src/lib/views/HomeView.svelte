<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import CanonicalIcon from '#lib/ui/icon/CanonicalIcon.svelte';
	import DataTable from '#lib/components/DataTable.svelte';
	import LoadingIndicator from '#lib/components/LoadingIndicator.svelte';
	import SampleCell from '#lib/components/SampleCell.svelte';
	import SourceBadge from '#lib/components/SourceBadge.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import UpdatedAt from '#lib/components/UpdatedAt.svelte';
	import Tabs from '#lib/ui/tabs/Tabs.svelte';
	import type { TabItem } from '#lib/ui/tabs/tabs.js';
	import {
		chartHref,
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
		type SidebarGroup,
		type SmokepingSource
	} from '#lib';
	import {
		computeHomeKpi,
		computeRankings,
		type KpiData,
		type MatrixData,
		type RankingCardData
	} from '#lib/utils/home-data.js';
	import { formatMsNum, formatPercent } from '#lib/utils/ui.js';

	const selectedSourceId = $derived(page.url.searchParams.get('source'));

	// Redirect legacy SmokePing ?target=A.B.C links to /targets/A/B/C
	$effect(() => {
		const legacyTarget = page.url.searchParams.get('target');
		if (legacyTarget) {
			void goto(targetHref(legacyTarget), { replace: true });
		}
	});

	function setSelectedSource(id: string) {
		const url = new URL(page.url.href);
		if (id === '__all__') {
			url.searchParams.delete('source');
		} else {
			url.searchParams.set('source', id);
		}
		void goto(`${url.pathname}${url.search}`, { replace: true });
	}

	const isReady = $derived(smokepingStore.manifest !== null && smokepingStore.summary !== null);
	const isLoading = $derived(
		(smokepingStore.loadingManifest || smokepingStore.loadingSummary) && !isReady
	);
	const loadError = $derived(smokepingStore.manifestError ?? smokepingStore.summaryError);

	const visibleSources = $derived<SmokepingSource[]>(
		selectedSourceId
			? smokepingStore.probeSources.filter((s) => s.id === selectedSourceId)
			: smokepingStore.probeSources
	);

	const targetGroups = $derived<SidebarGroup[]>(
		smokepingStore.sidebarGroups.filter((g) => g.navId !== 'chart')
	);

	const kpiData = $derived.by<KpiData | null>(() =>
		computeHomeKpi(
			smokepingStore.manifest,
			smokepingStore.summary,
			smokepingStore.navItems,
			selectedSourceId,
			i18n.locale
		)
	);

	const rankingsData = $derived.by<RankingCardData[] | null>(() =>
		computeRankings(smokepingStore.manifest, smokepingStore.summary, selectedSourceId)
	);

	const matrixData = $derived<MatrixData | null>(
		isReady ? { sources: visibleSources, groups: targetGroups } : null
	);

	const matrixColumns = $derived.by(() => [
		{ label: t('common.target'), sticky: true },
		...visibleSources.map((src) => ({
			label: resolveSourceLabel(src, i18n.locale),
			align: 'right' as const
		}))
	]);

	const matrixTotal = $derived(
		matrixData?.groups.reduce((sum, group) => sum + group.items.length, 0) ?? 0
	);

	const donutStyle = $derived.by(() => {
		const health = kpiData?.health;
		const total = kpiData?.totalProbes ?? 0;
		if (!health || total === 0) {
			return '--dashboard-ok-end: 0%; --dashboard-error-end: 0%; --dashboard-pending-end: 0%';
		}
		const okEnd = (health.healthy / total) * 100;
		const errorEnd = ((health.healthy + health.error) / total) * 100;
		const pendingEnd = ((health.healthy + health.error + health.warn) / total) * 100;
		return `--dashboard-ok-end: ${okEnd}%; --dashboard-error-end: ${errorEnd}%; --dashboard-pending-end: ${pendingEnd}%`;
	});

	const healthyPercent = $derived(
		kpiData && kpiData.totalProbes > 0
			? Math.round((kpiData.health.healthy / kpiData.totalProbes) * 100)
			: 0
	);

	let tableQuery = $state('');

	function targetLabel(targetId: string, fallback?: string): string {
		const raw =
			fallback ??
			smokepingStore.targetById.get(targetId)?.menu ??
			targetId.split('.').pop() ??
			targetId;
		return resolveTargetLabel(targetId, raw, i18n.locale);
	}

	function sourceMeta(sourceId: string): { name: string; color: string | null } {
		const s = smokepingStore.sourceById.get(sourceId);
		return {
			name: resolveSourceLabel(s ?? sourceId, i18n.locale),
			color: s?.color ?? null
		};
	}

	function itemSearchText(item: SidebarGroup['items'][number]): string {
		const label = item.targetId
			? resolveTargetLabel(item.targetId, item.label, i18n.locale)
			: stripLabelPrefix(item.label);
		return `${label} ${item.label} ${item.targetId ?? ''} ${item.probe ?? ''}`.toLowerCase();
	}

	const filteredGroups = $derived.by(() => {
		if (!matrixData) return [];
		const query = tableQuery.trim().toLowerCase();
		if (!query) return matrixData.groups;
		return matrixData.groups
			.map((group) => ({
				...group,
				items: group.items.filter((item) => itemSearchText(item).includes(query))
			}))
			.filter((group) => group.items.length > 0);
	});

	const filteredCount = $derived(
		filteredGroups.reduce((sum, group) => sum + group.items.length, 0)
	);

	const probeTabItems = $derived<TabItem[]>([
		{ id: '__all__', label: t('common.allProbes'), count: smokepingStore.probeSources.length },
		...smokepingStore.probeSources.map((s) => ({
			id: s.id,
			label: resolveSourceLabel(s, i18n.locale)
		}))
	]);

	const activeSourceTab = $derived(
		selectedSourceId && smokepingStore.probeSources.some((s) => s.id === selectedSourceId)
			? selectedSourceId
			: '__all__'
	);

	const activeSourceLabel = $derived.by(() => {
		if (!selectedSourceId) return '';
		const source = smokepingStore.sourceById.get(selectedSourceId);
		return resolveSourceLabel(source ?? selectedSourceId, i18n.locale);
	});
</script>

<svelte:head>
	<title>{t('sidebar.navHome')} / {siteConfig.title}</title>
</svelte:head>

<div class="dashboard">
	{#if loadError && !isReady}
		<div role="alert" class="error-banner">
			<div class="error-banner__main">
				{#if smokepingStore.errorCode}
					<code class="error-banner__code">{smokepingStore.errorCode}</code>
				{/if}
				<span class="error-banner__message">{loadError}</span>
			</div>
			<button
				type="button"
				class="p-button is-small"
				onclick={() => {
					smokepingStore.loadManifest();
					smokepingStore.loadSummary();
				}}
			>
				{t('common.retry')}
			</button>
		</div>
	{:else if isLoading}
		<div class="dashboard-loading">
			<LoadingIndicator label={t('home.loadingOverview')} />
		</div>
	{:else}
		<div class="overview-tabs-row">
			{#if probeTabItems.length > 2}
				<Tabs
					items={probeTabItems}
					value={activeSourceTab}
					onChange={setSelectedSource}
					ariaLabel={t('home.filterByProbe')}
					labels={{ scrollLeft: t('tabs.scrollLeft'), scrollRight: t('tabs.scrollRight') }}
				/>
			{/if}
			<UpdatedAt />
		</div>

		<div class="dashboard-columns">
			<div class="dashboard-column">
				<section
					class="dashboard-card overview-card overview-card--servers"
					aria-label={t('home.liveLatencyMatrix')}
				>
					<div class="overview-card__header">
						<h2 class="dashboard-card__title">
							<CanonicalIcon name="status" size={24} />
							{t('home.liveLatencyMatrix')}
						</h2>
						<div class="toolbar">
							<div class="filter-field">
								<CanonicalIcon name="filter" size={14} class="filter-field__icon" />
								<input
									class="filter-input has-icon"
									bind:value={tableQuery}
									type="text"
									placeholder={t('home.filterTargets')}
									aria-label={t('home.filterTargets')}
									autocomplete="off"
									spellcheck="false"
									onkeydown={(event) => {
										if (event.key === 'Escape') tableQuery = '';
									}}
								/>
							</div>
							<span class="count-label">
								{filteredCount}{#if tableQuery.trim()}
									/ {matrixTotal}{/if}
							</span>
						</div>
					</div>

					{#if !matrixData}
						<div class="empty-state">
							<p>{isLoading ? t('home.loadingOverview') : t('common.noEntries')}</p>
						</div>
					{:else if matrixData.groups.length === 0}
						<div class="empty-state">
							<p>{t('common.noEntries')}</p>
						</div>
					{:else if filteredGroups.length === 0}
						<div class="empty-state">
							<p>{t('home.noTargetsMatch', { query: tableQuery.trim() })}</p>
							<button type="button" class="p-button is-small" onclick={() => (tableQuery = '')}>
								{t('common.clearFilter')}
							</button>
						</div>
					{:else}
						<div class="matrix-list">
							{#each filteredGroups as group (group.id)}
								<section class="matrix-group">
									<div class="card__header">
										<h3 class="card__title">
											<a href={groupHref(group.id, { source: selectedSourceId })}>
												<TargetLabel
													text={resolveGroupLabel(group.id, group.label, i18n.locale)}
													truncate={false}
												/>
											</a>
										</h3>
										<span class="count-label">{group.items.length}</span>
									</div>

									<DataTable
										columns={matrixColumns}
										label={resolveGroupLabel(group.id, group.label, i18n.locale)}
									>
										{#each group.items as item (item.id)}
											<tr>
												<td class="is-sticky">
													{#if item.targetId}
														{@const tid = item.targetId}
														<a
															class="link-strong"
															href={targetHref(tid, { source: selectedSourceId })}
														>
															<TargetLabel
																text={resolveTargetLabel(tid, item.label, i18n.locale)}
																truncate={false}
															/>
														</a>
													{:else}
														<span class="u-muted">{stripLabelPrefix(item.label)}</span>
													{/if}
												</td>
												{#each matrixData.sources as src (src.id)}
													{@const sample = item.targetId
														? smokepingStore.sampleMap.get(`${item.targetId}::${src.id}`)
														: undefined}
													<td class="is-right">
														<SampleCell
															{sample}
															sourceName={resolveSourceLabel(src, i18n.locale)}
															probe={item.probe}
														/>
													</td>
												{/each}
											</tr>
										{/each}
									</DataTable>
								</section>
							{/each}
						</div>
					{/if}
				</section>
			</div>

			<div class="dashboard-column">
				<section
					class="dashboard-card overview-card overview-card--fleet"
					aria-label={t('home.fleetStatus')}
				>
					<div class="overview-card__header">
						<h2 class="dashboard-card__title">
							<CanonicalIcon name="status" size={24} />
							{t('home.fleetStatus')}
						</h2>
						{#if activeSourceLabel}
							<span class="overview-tag" title={activeSourceLabel}>{activeSourceLabel}</span>
						{/if}
					</div>
					<p class="overview-fleet-card__intro">
						{#if kpiData}
							{t('home.fleetIntro', {
								active: kpiData.activeProbes,
								total: kpiData.totalProbes,
								targets: kpiData.targetCount
							})}
						{:else}
							{t('common.noEntries')}
						{/if}
					</p>

					<div class="overview-fleet-summary">
						<div
							class="dashboard-donut"
							style={donutStyle}
							role="img"
							aria-label={kpiData
								? t('home.fleetIntro', {
										active: kpiData.activeProbes,
										total: kpiData.totalProbes,
										targets: kpiData.targetCount
									})
								: t('home.fleetStatus')}
						>
							<span>
								{kpiData && kpiData.totalProbes > 0 ? `${healthyPercent}%` : '-'}
							</span>
						</div>
						<div class="dashboard-legend overview-fleet-legend">
							<div>
								<span>
									<i class="dashboard-dot dashboard-dot--ok"></i>{t('home.healthOk')}
								</span>
								<strong>{kpiData?.health.healthy ?? '-'}</strong>
							</div>
							<div>
								<span>
									<i class="dashboard-dot dashboard-dot--error"></i>{t('home.healthError')}
								</span>
								<strong>{kpiData?.health.error ?? '-'}</strong>
							</div>
							<div>
								<span>
									<i class="dashboard-dot dashboard-dot--warn"></i>{t('home.healthWarn')}
								</span>
								<strong>{kpiData?.health.warn ?? '-'}</strong>
							</div>
							<div>
								<span>
									<i class="dashboard-dot"></i>{t('home.healthInactive')}
								</span>
								<strong>{kpiData?.health.inactive ?? '-'}</strong>
							</div>
						</div>
					</div>
				</section>

				<section class="dashboard-card" aria-label={t('home.overviewMetrics')}>
					<h2 class="dashboard-card__title">
						<CanonicalIcon name="switcher-dashboard" size={24} />
						{t('home.overviewMetrics')}
					</h2>
					{#if kpiData?.targetBreakdown}
						<p class="dashboard-card__intro">{kpiData.targetBreakdown}</p>
					{/if}
					<div class="dashboard-legend">
						<div>
							<span>{t('home.kpiTargets')}</span>
							<strong class="font-num">{kpiData?.targetCount ?? '-'}</strong>
						</div>
						<div>
							<span>{t('home.kpiActiveChecks')}</span>
							<strong class="font-num">
								{kpiData ? `${kpiData.activeProbes} / ${kpiData.totalProbes}` : '-'}
							</strong>
						</div>
						<div>
							<span>{t('home.kpiMedianRtt')}</span>
							<strong class="font-num">
								{#if kpiData?.globalMedianMs !== null && kpiData?.globalMedianMs !== undefined}
									{formatMsNum(kpiData.globalMedianMs)} ms
								{:else}
									—
								{/if}
							</strong>
						</div>
						<div>
							<span>{t('home.kpiLossAlerts')}</span>
							<strong class="font-num">{kpiData?.lossAlertCount ?? '-'}</strong>
						</div>
					</div>
				</section>

				<section class="dashboard-card" aria-label={t('home.rankings')}>
					<h2 class="dashboard-card__title">
						<CanonicalIcon name="layout-grid" size={24} />
						{t('home.rankings')}
					</h2>
					{#if !rankingsData}
						<div class="empty-state">
							<p>{isLoading ? t('home.loadingOverview') : t('common.noEntries')}</p>
						</div>
					{:else}
						<div class="rankings-grid rankings-grid--overview">
							{#each rankingsData as card (card.def.id)}
								{@const title = resolveChartLabel(
									card.def.id,
									card.def.title ?? card.def.menu ?? card.def.id,
									i18n.locale
								)}
								<div class="ranking-card">
									<h3 class="ranking-card__title">
										<a href={chartHref(card.def.id, { source: selectedSourceId })} {title}>
											{title}
										</a>
									</h3>
									{#if card.entries.length === 0}
										<p class="ranking-empty">{t('common.noEntries')}</p>
									{:else}
										<ul class="ranking-list">
											{#each card.entries as entry (`${card.def.id}-${entry.target}-${entry.source}`)}
												{@const src = sourceMeta(entry.source)}
												{@const label = targetLabel(entry.target)}
												<li class="ranking-row">
													<div class="ranking-row__main">
														<a
															class="ranking-row__name link-strong"
															href={targetHref(entry.target, { source: entry.source })}
															title={label}
														>
															<TargetLabel text={label} truncate={false} />
														</a>
														<SourceBadge label={src.name} color={src.color} />
													</div>
													<span class="ranking-row__value font-num">
														{#if card.def.unit === 'ms'}
															{formatMsNum(entry.value)}<span class="metric-cell__unit">ms</span>
														{:else}
															{formatPercent(entry.value)}
														{/if}
													</span>
												</li>
											{/each}
										</ul>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				</section>
			</div>
		</div>
	{/if}
</div>
