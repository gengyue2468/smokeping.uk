import type { SmokepingManifest, SmokepingSummary } from './smokeping.js';

// Summary is cached for at most 30 seconds; relative History also changes at
// each target's sampling boundary. Staleness changes one second after 3 steps.
export function refreshDeadline(
	manifest: SmokepingManifest,
	summary: SmokepingSummary,
	now: number
) {
	let deadline = Math.min(now + 30_000, summary.generatedAt * 1000 + 30_000);
	const steps = new Map<string, number>();
	for (const target of manifest.targets) {
		const step = target.step > 0 ? target.step : manifest.step;
		steps.set(target.id, step);
		if (step > 0)
			deadline = Math.min(deadline, (Math.floor(now / (step * 1000)) + 1) * step * 1000);
	}
	for (const sample of summary.samples) {
		const step = steps.get(sample.target) ?? 0;
		if (!sample.stale && sample.available && sample.updatedAt !== null && step > 0) {
			const staleAt = (sample.updatedAt + 3 * step + 1) * 1000;
			deadline = Math.min(deadline, staleAt);
		}
	}
	return deadline;
}
