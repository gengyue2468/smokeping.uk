export type BrandIconId = 'cloudflare' | 'google' | 'alibaba' | 'tencent' | 'bunny' | 'custom';

const KNOWN_ICONS = new Set<string>([
	'cloudflare',
	'google',
	'alibaba',
	'tencent',
	'bunny',
	'custom'
]);

const PREFIX_RE = /^\[([a-z0-9_-]+)\]\s*(.*)$/i;

export interface ParsedLabel {
	icon: BrandIconId | null;
	text: string;
}

export function parseLabelPrefix(raw: string): ParsedLabel {
	const match = PREFIX_RE.exec(raw);
	if (!match) return { icon: null, text: raw };
	const key = match[1].toLowerCase();
	if (!KNOWN_ICONS.has(key)) return { icon: null, text: raw };
	return {
		icon: key as BrandIconId,
		text: match[2] || raw
	};
}

export function stripLabelPrefix(raw: string): string {
	return parseLabelPrefix(raw).text;
}
