import type { TransitionConfig } from 'svelte/transition';
import type { SmokepingRange } from '../api/smokeping.js';

export const SMOKEPING_RANGES: Array<{ id: SmokepingRange; label: string }> = [
	{ id: '3h', label: '3h' },
	{ id: '10h', label: '10h' },
	{ id: '30h', label: '30h' },
	{ id: '10d', label: '10d' },
	{ id: '360d', label: '360d' }
];

export function isValidRange(val: string | null): val is SmokepingRange {
	return val === '3h' || val === '10h' || val === '30h' || val === '10d' || val === '360d';
}

export function easeOutExpo(t: number): number {
	return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function fadeTransition(
	_node: Element,
	params: { duration?: number } = {}
): TransitionConfig {
	return {
		duration: params.duration ?? 150,
		easing: easeOutExpo,
		css: (t) => `opacity: ${t};`
	};
}

export function scaleFadeTransition(
	_node: Element,
	params: { duration?: number; y?: number; scale?: number } = {}
): TransitionConfig {
	const y = params.y ?? -8;
	const scale = params.scale ?? 0.97;
	return {
		duration: params.duration ?? 180,
		easing: easeOutExpo,
		css: (t) =>
			`opacity: ${t}; transform: translateY(${(1 - t) * y}px) scale(${scale + (1 - scale) * t});`
	};
}

export function slideFadeX(
	_node: Element,
	params: { duration?: number; x?: number; scale?: number } = {}
): TransitionConfig {
	const x = params.x ?? 10;
	const scale = params.scale ?? 0.98;
	return {
		duration: params.duration ?? 180,
		easing: easeOutExpo,
		css: (t) =>
			`opacity: ${t}; transform: translateX(${(1 - t) * x}px) scale(${scale + (1 - scale) * t});`
	};
}

export function collapseHeight(
	node: Element,
	params: { duration?: number } = {}
): TransitionConfig {
	const height = parseFloat(getComputedStyle(node).height);
	return {
		duration: params.duration ?? 170,
		easing: easeOutExpo,
		css: (t) => `overflow: hidden; opacity: ${t}; height: ${t * height}px;`
	};
}

export function collapseFade(node: Element): TransitionConfig {
	const style = getComputedStyle(node);
	const height = parseFloat(style.height);
	const marginTop = parseFloat(style.marginTop);
	const marginBottom = parseFloat(style.marginBottom);
	return {
		duration: 200,
		easing: easeOutExpo,
		css: (t) =>
			`overflow: hidden; opacity: ${t}; height: ${t * height}px; margin-top: ${t * marginTop}px; margin-bottom: ${t * marginBottom}px;`
	};
}

export function formatMsNum(value: number | null | undefined): string {
	if (value === null || value === undefined || Number.isNaN(value)) return '—';
	if (value < 10) return value.toFixed(2);
	if (value < 100) return value.toFixed(1);
	return String(Math.round(value));
}

export function formatMs(value: number | null | undefined): string {
	if (value === null || value === undefined || Number.isNaN(value)) return '—';
	return `${formatMsNum(value)} ms`;
}

export function formatPercent(value: number | null | undefined): string {
	if (value === null || value === undefined || Number.isNaN(value)) return '—';
	if (value === 0) return '0%';
	if (value >= 10) return `${Math.round(value)}%`;
	return `${value.toFixed(1)}%`;
}

export function formatStep(seconds: number | null | undefined): string {
	if (!seconds || seconds <= 0) return '—';
	if (seconds < 60) return `${seconds}s`;
	if (seconds < 3600) {
		const m = seconds / 60;
		return Number.isInteger(m) ? `${m}m` : `${m.toFixed(1)}m`;
	}
	if (seconds < 86400) {
		const h = seconds / 3600;
		return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
	}
	const d = seconds / 86400;
	return Number.isInteger(d) ? `${d}d` : `${d.toFixed(1)}d`;
}

export function sourceBadgeStyle(color: string | null | undefined): string {
	if (!color) {
		return 'color: var(--text-secondary); background-color: var(--bg-tertiary);';
	}
	return `color: color-mix(in srgb, ${color} 38%, var(--text-primary)); background-color: color-mix(in srgb, ${color} 12%, var(--bg-tertiary));`;
}
