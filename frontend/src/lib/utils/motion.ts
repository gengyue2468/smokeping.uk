import type { TransitionConfig } from 'svelte/transition';

export const SIDEBAR_WIDTH = 268;
export const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const SKULLET_THEME = {
	light: {
		base: 'rgba(55, 53, 47, 0.08)',
		highlight: 'rgba(55, 53, 47, 0.14)'
	},
	dark: {
		base: 'rgba(255, 255, 255, 0.08)',
		highlight: 'rgba(255, 255, 255, 0.14)'
	},
	animation: 'pulse' as const,
	speed: 'slow' as const,
	radius: '4px'
};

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

export function collapseFade(node: Element, params: { duration?: number } = {}): TransitionConfig {
	const style = getComputedStyle(node);
	const height = parseFloat(style.height);
	const marginTop = parseFloat(style.marginTop);
	const marginBottom = parseFloat(style.marginBottom);
	return {
		duration: params.duration ?? 200,
		easing: easeOutExpo,
		css: (t) =>
			`overflow: hidden; opacity: ${t}; height: ${t * height}px; margin-top: ${t * marginTop}px; margin-bottom: ${t * marginBottom}px;`
	};
}
