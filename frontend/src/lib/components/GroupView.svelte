<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SkeletonBox } from 'skullet/svelte';
	import SidePeekButton from '#lib/components/SidePeekButton.svelte';
	import Tabs, { type TabItem } from '#lib/components/Tabs.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import {
		getProbeTerms,
		i18n,
		preferences,
		resolveGroupLabel,
		resolveSourceLabel,
		resolveTargetLabel,
		smokepingStore,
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

	const selectedSourceId = $derived(page.url.searchParams.get('source'));
	const containerTarget = $derived(smokepingStore.targetById.get(groupId) ?? null);

	/** All matching sidebarGroups under this container (exact match or prefix match) */
	const matchedGroups = $derived.by<SidebarGroup[]>(() => {
		return smokepingStore.sidebarGroups.filter(
			(g) =>
				g.navId !== 'chart' &&
				(g.id === groupId || g.id.startsWith(`${groupId}.`) || g.navId === groupId)
		);
	});

	const totalTargets = $derived(matchedGroups.reduce((sum, g) => sum + g.items.length, 0));

	const visibleSources = $derived<SmokepingSource[]>(
		selectedSourceId
			? smokepingStore.probeSources.filter((s) => s.id === selectedSourceId)
			: smokepingStore.probeSources
	);

	const probeTabItems = $derived<TabItem[]>([
		{ id: '__all__', label: t('common.allProbes'), count: smokepingStore.probeSources.length },
		...smokepingStore.probeSources.map((s) => ({
			id: s.id,
			label: resolveSourceLabel(s, i18n.locale)
		}))
	]);

	const isSummaryLoading = $derived(smokepingStore.loadingSummary && !smokepingStore.summary);

	function setSource(id: string) {
		void goto(targetHref(groupId, { source: id === '__all__' ? null : id }), { replace: true });
	}

	function formatMsNum(value: number | null): string {
		if (value === null) return '—';
		if (value < 10) return value.toFixed(2);
		if (value < 100) return value.toFixed(1);
		return String(Math.round(value));
	}

	function formatPercent(value: number | null): string {
		if (value === null) return '—';
		if (value === 0) return '0%';
		if (value >= 10) return `${Math.round(value)}%`;
		return `${value.toFixed(1)}%`;
	}

	function sampleCellClass(sample: SmokepingSample | undefined): string {
		if (!sample || !sample.available || sample.stale) return 'text-ink-muted';
		const loss = sample.lossPercent ?? 0;
		if (loss >= 50) return 'bg-status-error-bg/70 text-status-error';
		if (loss > 0) return 'bg-status-warn-bg/60 text-status-warn';
		return 'text-ink';
	}
</script>

<div class="mx-auto {preferences.containerClass} space-y-6 pb-10">
	<section class="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
		<h1 class="max-w-full min-w-0 text-lg font-semibold tracking-tight text-ink">
			<TargetLabel
				text={resolveGroupLabel(
					groupId,
					containerTarget?.title ?? containerTarget?.menu ?? groupId,
					i18n.locale
				)}
				iconClass="size-4"
				class="max-w-full"
			/>
		</h1>
		<span class="text-xs text-ink-muted tabular-nums">
			{t('common.targetsCount', { count: totalTargets })}
		</span>
	</section>

	{#if smokepingStore.probeSources.length > 0}
		<Tabs
			items={probeTabItems}
			value={selectedSourceId ?? '__all__'}
			onChange={setSource}
			ariaLabel="Probe filter"
		/>
	{/if}

	<div class="space-y-5">
		{#each matchedGroups as group (group.id)}
			<div class="overflow-hidden rounded-md border border-line-subtle">
				{#if matchedGroups.length > 1}
					<div
						class="flex items-center justify-between border-b border-line-subtle bg-surface-secondary/70 px-3.5 py-1.5"
					>
						<a
							href={targetHref(group.id, { source: selectedSourceId })}
							class="inline-flex min-w-0 items-center text-xs font-medium text-ink hover:underline"
						>
							<TargetLabel text={resolveGroupLabel(group.id, group.label, i18n.locale)} />
						</a>
						<span class="text-[11px] text-ink-muted tabular-nums">{group.items.length}</span>
					</div>
				{/if}

				<div class="overflow-x-auto">
					<table class="w-full border-collapse text-xs">
						<thead>
							<tr
								class="border-b border-line-subtle bg-surface-secondary text-[11px] text-ink-muted"
							>
								<th
									class="sticky left-0 z-10 bg-surface-secondary px-3.5 py-2 text-left font-medium md:w-64"
								>
									{t('common.target')}
								</th>
								<th class="px-2.5 py-2 text-left font-medium">{t('common.probe')}</th>
								{#each visibleSources as src (src.id)}
									<th class="px-2.5 py-2 text-right font-medium whitespace-nowrap">
										{resolveSourceLabel(src, i18n.locale)}
									</th>
								{/each}
							</tr>
						</thead>
						<tbody class="divide-y divide-line-subtle">
							{#each group.items as item (item.id)}
								<tr class="group/row transition-colors hover:bg-surface-secondary">
									<td
										class="sticky left-0 z-10 max-w-44 bg-surface px-3.5 py-2 transition-colors group-hover/row:bg-surface-secondary sm:max-w-64 md:w-64"
									>
										{#if item.targetId}
											{@const tid = item.targetId}
											<div class="relative flex items-center">
												<a
													href={targetHref(tid, { source: selectedSourceId })}
													class="flex min-w-0 flex-1 items-center font-medium text-ink hover:underline md:group-hover/row:pr-14"
												>
													<TargetLabel text={resolveTargetLabel(tid, item.label, i18n.locale)} />
												</a>
												<SidePeekButton targetId={tid} source={selectedSourceId} />
											</div>
										{:else}
											<TargetLabel text={item.label} class="text-ink" />
										{/if}
									</td>
									<td class="px-2.5 py-2 whitespace-nowrap text-ink-muted">
										{item.probe ?? '—'}
									</td>
									{#each visibleSources as src (src.id)}
										{@const sample = item.targetId
											? smokepingStore.sampleMap.get(`${item.targetId}::${src.id}`)
											: undefined}
										<td class="px-2 py-1.5 text-right whitespace-nowrap">
											{#if isSummaryLoading}
												<span class="inline-flex items-center justify-end py-0.5">
													<SkeletonBox width="44px" height="14px" radius="3px" />
												</span>
											{:else}
												<span
													class="inline-flex items-center justify-end gap-1 rounded-sm px-1.5 py-0.5 tabular-nums {sampleCellClass(
														sample
													)}"
												>
													{#if !sample || !sample.available}
														<span>—</span>
													{:else if (sample.lossPercent ?? 0) >= 100}
														<span>{t(getProbeTerms(item.probe).fullLossKey, { pct: 100 })}</span>
													{:else}
														<span>
															{#if sample.medianMs !== null}
																{formatMsNum(sample.medianMs)}<span
																	class="ml-0.5 text-[10px] text-ink-muted"
																>
																	ms
																</span>
															{:else}
																—
															{/if}
														</span>
														{#if (sample.lossPercent ?? 0) > 0}
															<span class="text-[10px] opacity-85">
																({formatPercent(sample.lossPercent)})
															</span>
														{/if}
													{/if}
												</span>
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
</div>
