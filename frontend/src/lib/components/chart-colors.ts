// Muted, warm pigments keep chart series distinct without changing status colours.
export const chartColors = {
	rust: '#bb7658',
	sage: '#6d9481',
	ochre: '#ba9455',
	brick: '#bd766d',
	plum: '#a78298',
	slate: '#7e95a0',
	olive: '#9a9565',
	clay: '#b18069'
} as const;

export function chartFill(color: string, alpha: number): string {
	const value = Number.parseInt(color.slice(1), 16);
	return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}
