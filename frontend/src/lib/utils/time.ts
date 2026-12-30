import { siteConfig } from '../config/index.js';

export const HKT_TIMEZONE = siteConfig.timezone;

export function getCurrentYear(): number {
	return new Date().getFullYear();
}

const dateTimePartsFmt = new Intl.DateTimeFormat('en-GB', {
	timeZone: siteConfig.timezone,
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
	hourCycle: 'h23'
});

interface HktCacheEntry {
	hm: string;
	hms: string;
	time: string;
}

const partsCache = new Map<number, Record<string, string>>();
const timeCache = new Map<number, HktCacheEntry>();
const MAX_PARTS_CACHE = 2000;

function getHktParts(unixSeconds: number) {
	const cached = partsCache.get(unixSeconds);
	if (cached) return cached;
	const parts = dateTimePartsFmt.formatToParts(new Date(unixSeconds * 1000));
	const map: Record<string, string> = {};
	for (const p of parts) {
		if (p.type !== 'literal') map[p.type] = p.value;
	}
	if (partsCache.size >= MAX_PARTS_CACHE) partsCache.clear();
	partsCache.set(unixSeconds, map);
	return map;
}

function getHktTimeEntry(unixSeconds: number): HktCacheEntry {
	const cached = timeCache.get(unixSeconds);
	if (cached) return cached;
	const p = getHktParts(unixSeconds);
	const hm = `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
	const entry: HktCacheEntry = {
		hm,
		hms: `${hm}:${p.second}`,
		time: `${p.hour}:${p.minute}:${p.second}`
	};
	if (timeCache.size >= MAX_PARTS_CACHE) timeCache.clear();
	timeCache.set(unixSeconds, entry);
	return entry;
}

export function formatHktDateTime(
	unixSeconds: number | null | undefined,
	options?: { seconds?: boolean; suffix?: boolean }
): string {
	if (unixSeconds === null || unixSeconds === undefined || Number.isNaN(unixSeconds)) return '-';
	const entry = getHktTimeEntry(unixSeconds);
	const base = options?.seconds ? entry.hms : entry.hm;
	return options?.suffix === false ? base : `${base} ${siteConfig.timezoneLabel}`;
}

export function formatHktTime(
	unixSeconds: number | null | undefined,
	options?: { suffix?: boolean }
): string {
	if (unixSeconds === null || unixSeconds === undefined || Number.isNaN(unixSeconds)) return '-';
	const base = getHktTimeEntry(unixSeconds).time;
	return options?.suffix === false ? base : `${base} ${siteConfig.timezoneLabel}`;
}

export function formatHktAxisTicks(timestamps: number[], spanSeconds: number): string[] {
	let prevDay = '';
	return timestamps.map((ts) => {
		const p = getHktParts(ts);
		const day = `${p.month}-${p.day}`;
		if (spanSeconds <= 86400 * 2) {
			const label =
				prevDay && day !== prevDay ? `${day} ${p.hour}:${p.minute}` : `${p.hour}:${p.minute}`;
			prevDay = day;
			return label;
		}
		if (spanSeconds <= 86400 * 60) {
			return day;
		}
		return `${p.year}-${p.month}`;
	});
}
