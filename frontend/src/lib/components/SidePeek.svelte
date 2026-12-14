<script lang="ts">
	import ChartPreview from '#lib/components/ChartPreview.svelte';
	import BaseSidePeek from '#lib/ui/side-peek/SidePeek.svelte';
	import { formatStep } from '#lib/utils/ui.js';
	import {
		formatHktDateTime,
		getProbeTerms,
		sidePeek,
		smokepingStore,
		t,
		targetHref,
		type SmokepingRange
	} from '#lib';

	let activeSource = $state<string | null>(null);
	let activeRange = $state<SmokepingRange>('3h');

	const target = $derived(
		sidePeek.targetId ? (smokepingStore.targetById.get(sidePeek.targetId) ?? null) : null
	);

	const fullPageHref = $derived(
		sidePeek.targetId
			? targetHref(sidePeek.targetId, {
					source: activeSource ?? sidePeek.initialSource,
					range: activeRange
				})
			: '/'
	);

	const lastSampleUpdatedAt = $derived.by<number | null>(() => {
		const tid = sidePeek.targetId;
		if (!tid || !target) return null;
		const src = activeSource ?? sidePeek.initialSource;
		if (src && src !== 'all') {
			return smokepingStore.sampleMap.get(`${tid}::${src}`)?.updatedAt ?? null;
		}
		let latest: number | null = null;
		for (const id of target.sources) {
			const ts = smokepingStore.sampleMap.get(`${tid}::${id}`)?.updatedAt ?? null;
			if (ts !== null && (latest === null || ts > latest)) latest = ts;
		}
		return latest;
	});
</script>

<BaseSidePeek
	bind:open={sidePeek.open}
	{fullPageHref}
	labels={{
		title: t('common.openInSidePeek'),
		close: t('common.closeSidePeek'),
		openAsFullPage: t('common.openAsFullPage'),
		openInNewTab: t('common.openInNewTab'),
		copyLink: t('common.copyLink'),
		copied: t('common.copied'),
		toastCopied: t('toast.linkCopied'),
		toastCopyFailed: t('toast.copyFailed')
	}}
>
	{#if sidePeek.targetId}
		<div class="space-y-5">
			<ChartPreview
				targetId={sidePeek.targetId}
				initialSource={sidePeek.initialSource}
				onMetaChange={({ source, range }: { source: string | null; range: SmokepingRange }) => {
					activeSource = source;
					activeRange = range;
				}}
			/>

			{#if target}
				<dl class="space-y-2 border-t border-line-subtle pt-4 text-xs">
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
							{t(getProbeTerms(target.probe).countKey, { count: target.pings })}
						</dd>
					</div>
					<div class="flex items-baseline gap-3">
						<dt class="w-24 shrink-0 text-ink-muted">{t('target.propSources')}</dt>
						<dd class="text-ink tabular-nums">
							{t('common.probesCount', { count: target.sources.length })}
						</dd>
					</div>
					<div class="flex items-baseline gap-3">
						<dt class="w-24 shrink-0 text-ink-muted">{t('target.propLastSample')}</dt>
						<dd class="text-ink tabular-nums">{formatHktDateTime(lastSampleUpdatedAt)}</dd>
					</div>
					{#if target.remark}
						<div class="flex items-baseline gap-3">
							<dt class="w-24 shrink-0 text-ink-muted">{t('target.propRemark')}</dt>
							<dd class="text-ink-secondary">{target.remark}</dd>
						</div>
					{/if}
				</dl>
			{/if}
		</div>
	{/if}
</BaseSidePeek>
