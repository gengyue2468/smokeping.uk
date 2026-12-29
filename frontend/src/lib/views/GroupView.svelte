<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import CanonicalIcon from '#lib/ui/icon/CanonicalIcon.svelte';
	import DataTable from '#lib/components/DataTable.svelte';
	import LoadingIndicator from '#lib/components/LoadingIndicator.svelte';
	import SampleCell from '#lib/components/SampleCell.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import UpdatedAt from '#lib/components/UpdatedAt.svelte';
	import Tabs from '#lib/ui/tabs/Tabs.svelte';
	import type { TabItem } from '#lib/ui/tabs/tabs.js';
	import {
		i18n,
		resolveGroupLabel,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingStore,
		stripLabelPrefix,
		t,
		targetHref,
		type SidebarGroup,
		type SmokepingSource
	} from '#lib';

	interface Props {
		groupId: string;
	}

	let { groupId }: Props = $props();

	const selectedSourceId = $derived(page.url.searchParams.get('source'));
	const containerTarget = $derived(smokepingStore.targetById.get(groupId) ?? null);

	const matchedGroups = $derived.by<SidebarGroup[]>(() => {
		return smokepingStore.sidebarGroups.filter(
			(g) =>
				g.navId !== 'chart' &&
				(g.id === groupId || g.id.startsWith(`${groupId}.`) || g.navId === groupId)
		);
	});

	const totalTargets = $derived.by(() => {
		const ids = new Set<string>();
		for (const group of matchedGroups) {
			for (const item of group.items) {
				if (item.targetId) ids.add(item.targetId);
			}
		}
		return ids.size;
	});

	const sourceTargetCounts = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const group of matchedGroups) {
			for (const item of group.items) {
				const target = item.targetId ? smokepingStore.targetById.get(item.targetId) : null;
				if (!target) continue;
				for (const sourceId of new Set(target.sources)) {
					counts.set(sourceId, (counts.get(sourceId) ?? 0) + 1);
				}
			}
		}
		return counts;
	});

	const sourceTabItems = $derived<TabItem[]>([
		{ id: '__all__', label: t('common.allProbes'), count: totalTargets },
		...smokepingStore.probeSources.map((s) => ({
			id: s.id,
			label: resolveSourceLabel(s, i18n.locale),
			count: sourceTargetCounts.get(s.id) ?? 0
		}))
	]);

	const activeSourceTab = $derived(
		selectedSourceId && smokepingStore.probeSources.some((s) => s.id === selectedSourceId)
			? selectedSourceId
			: '__all__'
	);

	const visibleSources = $derived<SmokepingSource[]>(
		activeSourceTab === '__all__'
			? smokepingStore.probeSources
			: smokepingStore.probeSources.filter((s) => s.id === activeSourceTab)
	);

	const visibleCount = $derived(
		activeSourceTab === '__all__' ? totalTargets : (sourceTargetCounts.get(activeSourceTab) ?? 0)
	);

	const isSummaryLoading = $derived(smokepingStore.loadingSummary && !smokepingStore.summary);

	const groupColumns = $derived.by(() => [
		{ label: t('common.target'), sticky: true },
		{ label: t('common.probe') },
		...visibleSources.map((src) => ({
			label: resolveSourceLabel(src, i18n.locale),
			align: 'right' as const
		}))
	]);

	function setSource(id: string) {
		void goto(targetHref(groupId, { source: id === '__all__' ? null : id }), {
			replace: true,
			reset: false
		});
	}
</script>

<div class="page">
	<div class="detail-header">
		<div class="detail-header__main">
			<h1 class="page-title">
				<TargetLabel
					text={resolveGroupLabel(
						groupId,
						containerTarget?.title ?? containerTarget?.menu ?? groupId,
						i18n.locale
					)}
					truncate={false}
				/>
			</h1>
		</div>
		<UpdatedAt />
	</div>

	{#if sourceTabItems.length > 2}
		<div class="overview-tabs-row">
			<Tabs
				items={sourceTabItems}
				value={activeSourceTab}
				onChange={setSource}
				ariaLabel={t('home.filterByProbe')}
				labels={{ scrollLeft: t('tabs.scrollLeft'), scrollRight: t('tabs.scrollRight') }}
			/>
		</div>
	{/if}

	<div class="card card--flush">
		<div class="card__header">
			<h2 class="card__title">
				<CanonicalIcon name="connected" size={24} />{t('common.targets')}
			</h2>
			{#if !isSummaryLoading}
				<span class="count-label">{visibleCount}</span>
			{/if}
		</div>

		{#if isSummaryLoading && matchedGroups.length === 0}
			<div class="empty-state">
				<LoadingIndicator label={t('sidebar.loadingServers')} />
			</div>
		{:else if matchedGroups.length === 0}
			<div class="empty-state">
				<p>{t('common.noEntries')}</p>
			</div>
		{:else}
			<div class="matrix-list">
				{#each matchedGroups as group (group.id)}
					<section class="matrix-group">
						{#if matchedGroups.length > 1}
							<div class="card__header">
								<h2 class="card__title">
									<a href={targetHref(group.id, { source: selectedSourceId })}>
										<TargetLabel
											text={resolveGroupLabel(group.id, group.label, i18n.locale)}
											truncate={false}
										/>
									</a>
								</h2>
								<span class="count-label">{group.items.length}</span>
							</div>
						{/if}

						<DataTable
							columns={groupColumns}
							label={resolveGroupLabel(group.id, group.label, i18n.locale)}
						>
							{#each group.items as item (item.id)}
								<tr>
									<td class="is-sticky">
										{#if item.targetId}
											{@const tid = item.targetId}
											<a class="link-strong" href={targetHref(tid, { source: selectedSourceId })}>
												<TargetLabel
													text={resolveTargetLabel(tid, item.label, i18n.locale)}
													truncate={false}
												/>
											</a>
										{:else}
											<span class="u-muted">{stripLabelPrefix(item.label)}</span>
										{/if}
									</td>
									<td class="u-muted">{item.probe ?? '—'}</td>
									{#each visibleSources as src (src.id)}
										{@const sample = item.targetId
											? smokepingStore.sampleMap.get(`${item.targetId}::${src.id}`)
											: undefined}
										<td class="is-right">
											<SampleCell
												{sample}
												sourceName={resolveSourceLabel(src, i18n.locale)}
												probe={item.probe}
												loading={isSummaryLoading}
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
	</div>
</div>
