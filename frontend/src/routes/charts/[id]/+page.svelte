<script lang="ts">
	import { page } from '$app/state';
	import { i18n, resolveChartLabel, siteConfig, smokepingStore, uiThemeLoader } from '#lib';

	const chartId = $derived(decodeURIComponent(page.params.id ?? 'loss'));
	const currentDef = $derived(
		smokepingStore.manifest?.presentation.charts.find((c) => c.id === chartId) ?? null
	);
	const currentTitle = $derived(
		resolveChartLabel(chartId, currentDef?.title ?? currentDef?.menu ?? chartId, i18n.locale)
	);
	const ChartView = $derived(uiThemeLoader.getView('ChartView'));

	$effect(() => {
		const themeId = uiThemeLoader.bundle?.id;
		if (themeId) void uiThemeLoader.ensureView('ChartView', themeId);
	});
</script>

<svelte:head>
	<title>{currentTitle} / {siteConfig.title}</title>
</svelte:head>

{#if ChartView}
	<ChartView />
{/if}
