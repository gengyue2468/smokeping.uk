import type { SmokepingRange } from '../api/smokeping.js';

export type YScale = 'zero' | 'auto';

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
		return 'color: var(--vf-color-text-muted);';
	}
	return `color: color-mix(in srgb, ${color} 38%, var(--vf-color-text-default));`;
}
