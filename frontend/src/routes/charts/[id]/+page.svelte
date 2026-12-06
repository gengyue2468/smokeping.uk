<script lang="ts">
	import { page } from '$app/state';
	import { getThemeBundle } from '#lib/themes/index.js';
	import { i18n, preferences, resolveChartLabel, siteConfig, smokepingStore } from '#lib';

	const chartId = $derived(decodeURIComponent(page.params.id ?? 'loss'));
	const currentDef = $derived(
		smokepingStore.manifest?.presentation.charts.find((c) => c.id === chartId) ?? null
	);
	const currentTitle = $derived(
		resolveChartLabel(chartId, currentDef?.title ?? currentDef?.menu ?? chartId, i18n.locale)
	);
	const ChartView = $derived(getThemeBundle(preferences.uiTheme).ChartView);
</script>

<svelte:head>
	<title>{currentTitle} / {siteConfig.title}</title>
</svelte:head>

<ChartView />
