// Retro print/terminal palette: aged warm primaries with a few cool accents.
export const chartColors = {
	rust: '#c4552d',
	sage: '#4f8a7b',
	ochre: '#cf9b2f',
	brick: '#a8463f',
	plum: '#825a7a',
	slate: '#4d7796',
	olive: '#83913f',
	clay: '#a16a42'
} as const;

export function chartFill(color: string, alpha: number): string {
	const value = Number.parseInt(color.slice(1), 16);
	return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}
