export function parseSyncFreshnessSeconds(value: string | undefined): number | null {
	if (!value?.trim()) return null;
	const seconds = Number(value);
	return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function isSyncStale(completedAt: number, now: number, freshnessSeconds: number | null) {
	return freshnessSeconds !== null && now - completedAt > freshnessSeconds;
}

export function isValidSync(value: unknown): value is { version: 1; completedAt: number } {
	if (!value || typeof value !== 'object') return false;
	const sync = value as Record<string, unknown>;
	return (
		sync.version === 1 &&
		typeof sync.completedAt === 'number' &&
		Number.isSafeInteger(sync.completedAt) &&
		sync.completedAt > 0
	);
}
