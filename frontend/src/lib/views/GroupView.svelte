<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import DataTable from '#lib/components/DataTable.svelte';
	import LoadingIndicator from '#lib/components/LoadingIndicator.svelte';
	import SampleCell from '#lib/components/SampleCell.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import UpdatedAt from '#lib/components/UpdatedAt.svelte';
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

	const sourceTabItems = $derived([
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

<div class="center">
	<div class="breadcrumb">
		<a href="/">{t('sidebar.navHome')}</a>
	</div>
	<div class="pagehead">
		<div class="pagehead-title">
			<h1>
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

	<fieldset class="box">
		<legend>{t('common.targets')} ({visibleCount})</legend>
		{#if sourceTabItems.length > 2}
			<div class="toolbar toolbar--filter">
				<div class="toolbar__group">
					<select
						aria-label={t('home.filterByProbe')}
						value={activeSourceTab}
						onchange={(event) => setSource(event.currentTarget.value)}
					>
						{#each sourceTabItems as tab (tab.id)}
							<option value={tab.id}>{tab.label} ({tab.count})</option>
						{/each}
					</select>
				</div>
			</div>
		{/if}

		{#if isSummaryLoading && matchedGroups.length === 0}
			<LoadingIndicator label={t('sidebar.loadingServers')} />
		{:else if matchedGroups.length === 0}
			<p class="empty">{t('common.noEntries')}</p>
		{:else}
			<div class="matrix-list">
				{#each matchedGroups as group (group.id)}
					<section class="matrix-group">
						{#if matchedGroups.length > 1}
							<h3 class="subhead">
								<a href={targetHref(group.id, { source: selectedSourceId })}>
									{resolveGroupLabel(group.id, group.label, i18n.locale)}
								</a>
								<span class="count-label"> ({group.items.length})</span>
							</h3>
						{/if}

						<DataTable
							columns={groupColumns}
							label={resolveGroupLabel(group.id, group.label, i18n.locale)}
						>
							{#each group.items as item (item.id)}
								<tr>
									<td>
										{#if item.targetId}
											{@const tid = item.targetId}
											<a href={targetHref(tid, { source: selectedSourceId })}>
												<TargetLabel
													text={resolveTargetLabel(tid, item.label, i18n.locale)}
													truncate={false}
												/>
											</a>
										{:else}
											<span class="muted">{stripLabelPrefix(item.label)}</span>
										{/if}
									</td>
									<td class="muted">{item.probe ?? '—'}</td>
									{#each visibleSources as src (src.id)}
										{@const sample = item.targetId
											? smokepingStore.sampleMap.get(`${item.targetId}::${src.id}`)
											: undefined}
										<td class="num">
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
	</fieldset>
</div>
