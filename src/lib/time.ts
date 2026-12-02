export const HKT_TIMEZONE = 'Asia/Hong_Kong';

const dateTimePartsFmt = new Intl.DateTimeFormat('en-GB', {
	timeZone: HKT_TIMEZONE,
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
	hourCycle: 'h23'
});

function getHktParts(unixSeconds: number) {
	const parts = dateTimePartsFmt.formatToParts(new Date(unixSeconds * 1000));
	const map: Record<string, string> = {};
	for (const p of parts) {
		if (p.type !== 'literal') map[p.type] = p.value;
	}
	return map;
}

export function formatHktDateTime(
	unixSeconds: number | null | undefined,
	options?: { seconds?: boolean; suffix?: boolean }
): string {
	if (unixSeconds === null || unixSeconds === undefined || Number.isNaN(unixSeconds)) return '—';
	const p = getHktParts(unixSeconds);
	const time = options?.seconds ? `${p.hour}:${p.minute}:${p.second}` : `${p.hour}:${p.minute}`;
	const base = `${p.year}-${p.month}-${p.day} ${time}`;
	return options?.suffix === false ? base : `${base} HKT`;
}

export function formatHktTime(
	unixSeconds: number | null | undefined,
	options?: { suffix?: boolean }
): string {
	if (unixSeconds === null || unixSeconds === undefined || Number.isNaN(unixSeconds)) return '—';
	const p = getHktParts(unixSeconds);
	const base = `${p.hour}:${p.minute}:${p.second}`;
	return options?.suffix === false ? base : `${base} HKT`;
}
