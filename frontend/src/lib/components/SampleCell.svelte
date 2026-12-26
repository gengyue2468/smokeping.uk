<script lang="ts">
	import SkeletonBlock from './SkeletonBlock.svelte';
	import { t } from '#lib/stores/i18n.svelte.js';
	import { getProbeTerms } from '#lib/config/index.js';
	import type { SmokepingSample } from '#lib/api/smokeping.js';
	import { sampleCellClass, sampleTooltip } from '#lib/utils/home-data.js';
	import { formatMsNum, formatPercent } from '#lib/utils/ui.js';

	interface Props {
		sample?: SmokepingSample;
		sourceName: string;
		probe?: string | null;
		loading?: boolean;
	}

	let { sample, sourceName, probe = null, loading = false }: Props = $props();

	const terms = $derived(getProbeTerms(probe));
</script>

{#if loading}
	<span class="sample-cell">
		<SkeletonBlock width="2.75rem" height="0.875rem" />
	</span>
{:else}
	<span class="sample-cell {sampleCellClass(sample)}" title={sampleTooltip(sample, sourceName)}>
		{#if !sample || !sample.available}
			<span>—</span>
		{:else if (sample.lossPercent ?? 0) >= 100}
			<span>{t(terms.fullLossKey, { pct: 100 })}</span>
		{:else}
			<span>
				{#if sample.medianMs !== null}
					{formatMsNum(sample.medianMs)}<span class="sample-cell__unit">ms</span>
				{:else}
					—
				{/if}
			</span>
			{#if (sample.lossPercent ?? 0) > 0}
				<span class="sample-cell__loss">({formatPercent(sample.lossPercent)})</span>
			{/if}
		{/if}
		{#if sample?.available && sample.stale}
			<span class="sample-cell__stale">{t('home.stale')}</span>
		{/if}
	</span>
{/if}
