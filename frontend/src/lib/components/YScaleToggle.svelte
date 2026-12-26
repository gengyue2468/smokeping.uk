<script lang="ts">
	import { t } from '#lib/stores/i18n.svelte.js';
	import type { YScale } from '#lib/utils/ui.js';

	interface Props {
		value: YScale;
		onChange: (value: YScale) => void;
	}

	let { value, onChange }: Props = $props();
</script>

<div class="segmented" role="group" aria-label={t('chart.yScaleLabel')}>
	<button
		type="button"
		class="segmented__btn"
		aria-pressed={value === 'zero'}
		onclick={() => onChange('zero')}
	>
		{t('chart.yScaleZero')}
	</button>
	<button
		type="button"
		class="segmented__btn"
		aria-pressed={value === 'auto'}
		onclick={() => onChange('auto')}
	>
		{t('chart.yScaleAuto')}
	</button>
</div>
