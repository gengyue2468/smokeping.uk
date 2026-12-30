import type { Component, ComponentProps } from 'svelte';
import type SmokepingChartComponent from './SmokepingChart.svelte';

export type SmokepingChartComponentType = Component<ComponentProps<typeof SmokepingChartComponent>>;

let pending: Promise<SmokepingChartComponentType | null> | null = null;

export function loadSmokepingChart(): Promise<SmokepingChartComponentType | null> {
	if (!pending) {
		pending = import('./SmokepingChart.svelte')
			.then((module) => module.default)
			.catch(() => {
				pending = null;
				return null;
			});
	}
	return pending;
}
