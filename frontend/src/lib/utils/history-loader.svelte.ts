import { untrack } from 'svelte';
import { isCancelError } from '../api/http.js';
import { smokepingApi, type SmokepingHistory, type SmokepingRange } from '../api/smokeping.js';
import { t } from '../stores/i18n.svelte.js';
import { smokepingStore } from '../stores/smokeping.svelte.js';

interface HistoryQuery {
	target: string;
	sources: string[];
	range: SmokepingRange;
}

export class HistoryLoader {
	history = $state<SmokepingHistory | null>(null);
	loading = $state(true);
	error = $state<string | null>(null);
	private reloadNonce = $state(0);

	reload() {
		this.reloadNonce += 1;
	}

	watch(getQuery: () => HistoryQuery | null) {
		let lastRefreshTick: number | null = null;
		$effect(() => {
			const tick = smokepingStore.refreshTick;
			if (lastRefreshTick === null) {
				lastRefreshTick = tick;
				return;
			}
			if (tick === lastRefreshTick) return;
			lastRefreshTick = tick;
			if (untrack(() => this.loading && this.history === null)) return;
			this.reloadNonce += 1;
		});

		$effect(() => {
			void this.reloadNonce;
			const query = getQuery();
			if (!query || !query.target || query.sources.length === 0) return;

			const controller = new AbortController();
			this.loading = true;
			this.error = null;

			smokepingApi
				.getHistory(query, { signal: controller.signal })
				.then((data) => {
					if (controller.signal.aborted) return;
					this.history = data;
				})
				.catch((err: unknown) => {
					if (isCancelError(err) || controller.signal.aborted) return;
					this.error = err instanceof Error ? err.message : t('chart.loadFailed');
				})
				.finally(() => {
					if (!controller.signal.aborted) {
						this.loading = false;
					}
				});

			return () => controller.abort();
		});

		// Automatically retry only failed charts on subsequent polls even if generation is unchanged
		$effect(() => {
			const tick = smokepingStore.pollTick;
			if (tick === 0) return;
			if (untrack(() => this.error !== null && getQuery() !== null)) {
				this.reload();
			}
		});
	}
}
