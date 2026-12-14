export const BRAND_ICON_IDS = [
	'cloudflare',
	'google',
	'alibaba',
	'tencent',
	'bunny',
	'telecom',
	'unicom',
	'mobile',
	'cernet',
	'custom'
] as const;

export type BrandIconId = (typeof BRAND_ICON_IDS)[number];

const KNOWN_ICONS = new Set<string>(BRAND_ICON_IDS);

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
