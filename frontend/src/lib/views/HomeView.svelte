<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import DataTable from '#lib/components/DataTable.svelte';
	import LoadingIndicator from '#lib/components/LoadingIndicator.svelte';
	import SampleCell from '#lib/components/SampleCell.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import UpdatedAt from '#lib/components/UpdatedAt.svelte';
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
		void goto(`${url.pathname}${url.search}`, { replace: true, reset: false });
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

	const overallTone = $derived.by(() => {
		if (!kpiData || kpiData.totalProbes === 0) return '';
		if (kpiData.health.error > 0) return 'down';
		if (kpiData.health.warn > 0 || kpiData.health.inactive > 0) return 'degraded';
		return 'operational';
	});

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

	const probeOptions = $derived([
		{ id: '__all__', label: `${t('common.allProbes')} (${smokepingStore.probeSources.length})` },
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

<div class="center">
	<div class="pagehead">
		<div class="pagehead-title">
			<h1>{t('sidebar.navHome')}</h1>
			{#if activeSourceLabel}
				<span class="meta">{activeSourceLabel}</span>
			{/if}
		</div>
		<UpdatedAt />
	</div>

	{#if loadError && !isReady}
		<div class="errorbox" role="alert">
			{#if smokepingStore.errorCode}<code>{smokepingStore.errorCode}</code>{/if}
			{loadError}
			<button
				type="button"
				onclick={() => {
					smokepingStore.loadManifest();
					smokepingStore.loadSummary();
				}}
			>
				{t('common.retry')}
			</button>
		</div>
	{:else if isLoading}
		<LoadingIndicator label={t('home.loadingOverview')} />
	{:else}
		<div class="statusline {overallTone ? `status-${overallTone}` : ''}">
			<div class="statusline-main">
				<b>
					{#if kpiData}
						{t('home.fleetIntro', {
							active: kpiData.activeProbes,
							total: kpiData.totalProbes,
							targets: kpiData.targetCount
						})}
					{:else}
						{t('common.noEntries')}
					{/if}
				</b>
				{#if kpiData}
					<span class="meta">
						{t('home.healthOk')}
						{kpiData.health.healthy} / {t('home.healthWarn')}
						{kpiData.health.warn} / {t('home.healthError')}
						{kpiData.health.error} / {t('home.healthInactive')}
						{kpiData.health.inactive}
					</span>
				{/if}
			</div>
		</div>

		<fieldset class="box">
			<legend>{t('common.targets')} ({filteredCount})</legend>
			<div class="toolbar toolbar--filter">
				<div class="toolbar__group">
					{#if probeOptions.length > 2}
						<select
							aria-label={t('home.filterByProbe')}
							value={activeSourceTab}
							onchange={(event) => setSelectedSource(event.currentTarget.value)}
						>
							{#each probeOptions as option (option.id)}
								<option value={option.id}>{option.label}</option>
							{/each}
						</select>
					{/if}
					<input
						class="filter-input"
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
			</div>

			{#if !matrixData}
				<p class="empty">{isLoading ? t('home.loadingOverview') : t('common.noEntries')}</p>
			{:else if matrixData.groups.length === 0}
				<p class="empty">{t('common.noEntries')}</p>
			{:else if filteredGroups.length === 0}
				<p class="empty">
					{t('home.noTargetsMatch', { query: tableQuery.trim() })}
					<button type="button" onclick={() => (tableQuery = '')}>
						{t('common.clearFilter')}
					</button>
				</p>
			{:else}
				<div class="matrix-list">
					{#each filteredGroups as group (group.id)}
						<section class="matrix-group">
							<h3 class="subhead">
								<a href={groupHref(group.id, { source: selectedSourceId })}>
									{resolveGroupLabel(group.id, group.label, i18n.locale)}
								</a>
								<span class="count-label"> ({group.items.length})</span>
							</h3>
							<DataTable
								columns={matrixColumns}
								label={resolveGroupLabel(group.id, group.label, i18n.locale)}
							>
								{#each group.items as item (item.id)}
									<tr>
										<td>
											{#if item.targetId}
												{@const tid = item.targetId}
												<a
													href={targetHref(tid, { source: selectedSourceId })}
													title={targetLabel(tid, item.label)}
												>
													<TargetLabel
														text={resolveTargetLabel(tid, item.label, i18n.locale)}
														truncate={false}
													/>
												</a>
											{:else}
												<span class="muted">{stripLabelPrefix(item.label)}</span>
											{/if}
										</td>
										{#each matrixData.sources as src (src.id)}
											{@const sample = item.targetId
												? smokepingStore.sampleMap.get(`${item.targetId}::${src.id}`)
												: undefined}
											<td class="num">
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
		</fieldset>
	{/if}
</div>

<aside class="rightinfo">
	{#if kpiData}
		<fieldset class="box">
			<legend>{t('home.fleetStatus')}</legend>
			<dl class="kv">
				<dt><span class="dot dot-ok"></span>{t('home.healthOk')}</dt>
				<dd>{kpiData.health.healthy}</dd>
				<dt><span class="dot dot-error"></span>{t('home.healthError')}</dt>
				<dd>{kpiData.health.error}</dd>
				<dt><span class="dot dot-warn"></span>{t('home.healthWarn')}</dt>
				<dd>{kpiData.health.warn}</dd>
				<dt><span class="dot"></span>{t('home.healthInactive')}</dt>
				<dd>{kpiData.health.inactive}</dd>
			</dl>
		</fieldset>

		<fieldset class="box">
			<legend>{t('home.overviewMetrics')}</legend>
			<dl class="kv">
				<dt>{t('home.kpiTargets')}</dt>
				<dd>{kpiData.targetCount}</dd>
				<dt>{t('home.kpiActiveChecks')}</dt>
				<dd>{kpiData.activeProbes} / {kpiData.totalProbes}</dd>
				<dt>{t('home.kpiMedianRtt')}</dt>
				<dd>
					{#if kpiData.globalMedianMs !== null}
						{formatMsNum(kpiData.globalMedianMs)} ms
					{:else}
						-
					{/if}
				</dd>
				<dt>{t('home.kpiLossAlerts')}</dt>
				<dd>{kpiData.lossAlertCount}</dd>
			</dl>
			{#if kpiData.targetBreakdown}
				<p class="small">{kpiData.targetBreakdown}</p>
			{/if}
		</fieldset>
	{:else if isLoading}
		<fieldset class="box">
			<legend>{t('home.overviewMetrics')}</legend>
			<p class="muted">{t('home.loadingOverview')}</p>
		</fieldset>
	{/if}

	{#if rankingsData}
		<fieldset class="box">
			<legend>{t('home.rankings')}</legend>
			{#each rankingsData as card (card.def.id)}
				{@const title = resolveChartLabel(
					card.def.id,
					card.def.title ?? card.def.menu ?? card.def.id,
					i18n.locale
				)}
				<h3 class="subhead">
					<a href={chartHref(card.def.id, { source: selectedSourceId })}>{title}</a>
				</h3>
				{#if card.entries.length === 0}
					<p class="empty">{t('common.noEntries')}</p>
				{:else}
					<ol class="ranklist">
						{#each card.entries as entry (`${card.def.id}-${entry.target}-${entry.source}`)}
							{@const src = sourceMeta(entry.source)}
							{@const label = targetLabel(entry.target)}
							<li>
								<a href={targetHref(entry.target, { source: entry.source })} title={label}>
									<TargetLabel text={label} />
								</a>
								<span class="meta">
									{src.name} /
									{#if card.def.unit === 'ms'}
										{formatMsNum(entry.value)} ms
									{:else}
										{formatPercent(entry.value)}
									{/if}
								</span>
							</li>
						{/each}
					</ol>
				{/if}
			{/each}
		</fieldset>
	{/if}
</aside>
