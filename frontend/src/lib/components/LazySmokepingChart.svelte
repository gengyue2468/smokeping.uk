<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import type SmokepingChartComponent from './SmokepingChart.svelte';
	import { loadSmokepingChart, type SmokepingChartComponentType } from './lazy-smokeping-chart.js';

	let chartProps: ComponentProps<typeof SmokepingChartComponent> = $props();
	let Chart = $state<SmokepingChartComponentType | null>(null);

	void loadSmokepingChart().then((component) => {
		if (component) Chart = component;
	});
</script>

{#if Chart}
	<Chart {...chartProps} />
{:else}
	<div class="chart-canvas" aria-hidden="true" style="height: {chartProps.height ?? 240}px;"></div>
{/if}
