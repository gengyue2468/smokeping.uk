<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { chartHref, smokepingStore } from '#lib';

	$effect(() => {
		const firstChartId = smokepingStore.manifest?.presentation.charts[0]?.id ?? 'loss';
		const source = page.url.searchParams.get('source');
		void goto(chartHref(firstChartId, { source }), { replace: true });
	});
</script>
