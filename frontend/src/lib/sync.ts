export function parseSyncFreshnessSeconds(value: string | undefined): number | null {
	if (!value?.trim()) return null;
	const seconds = Number(value);
	return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function isSyncStale(completedAt: number, now: number, freshnessSeconds: number | null) {
	return freshnessSeconds !== null && now - completedAt > freshnessSeconds;
}

export function isValidSync(
	value: unknown
): value is { version: 1; completedAt: number; generation?: string } {
	if (!value || typeof value !== 'object') return false;
	const sync = value as Record<string, unknown>;
	return (
		sync.version === 1 &&
		(sync.generation === undefined ||
			(typeof sync.generation === 'string' && /^[0-9a-f]{32}$/.test(sync.generation))) &&
		typeof sync.completedAt === 'number' &&
		Number.isSafeInteger(sync.completedAt) &&
		sync.completedAt > 0
	);
}

export function shouldRefreshGeneration(
	previous: { generation?: string } | null,
	next: { generation?: string },
	manual: boolean
): boolean {
	return manual || !next.generation || next.generation !== previous?.generation;
}
