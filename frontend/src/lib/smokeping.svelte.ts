import { tick } from 'svelte';
import { HistoryTracker } from './history-tracker.js';
import { refreshDeadline } from './refresh-window.js';
import { isCancelError } from './http.js';
import { t } from './i18n.svelte.js';
import {
	buildNavItems,
	buildSidebarGroups,
	type NavId,
	type NavItem,
	type SidebarGroup
} from './navigation.js';
import {
	smokepingApi,
	installPreparedHistory,
	clearPreparedHistory,
	type SmokepingHistoryParams,
	type SmokepingManifest,
	type SmokepingSample,
	type SmokepingSource,
	type SmokepingSummary,
	type SmokepingSync,
	type SmokepingTarget
} from './smokeping.js';
import { appState, appStore, type RefreshInterval } from './store.svelte.js';
import { toast } from './toast.svelte.js';
import { isSyncStale, isValidSync, parseSyncFreshnessSeconds } from './sync.js';

export type { RefreshInterval };

const REFRESH_MS: Record<RefreshInterval, number> = {
	off: 0,
	'30s': 30_000,
	'1m': 60_000,
	'5m': 300_000
};
const isBrowser = typeof window !== 'undefined';
const syncFreshnessSeconds = parseSyncFreshnessSeconds(
	import.meta.env.VITE_SYNC_FRESHNESS_SECONDS as string | undefined
);

// Refuse to publish an unprepared chart topology: those components only mount
// after their manifest or ranking inputs become visible.
function sameChartTopology(a: SmokepingSummary, b: SmokepingSummary): boolean {
	const keys = (summary: SmokepingSummary) =>
		Object.entries(summary.charts)
			.map(([chart, entries]) => [chart, entries.map((entry) => [entry.target, entry.source])])
			.sort(([left], [right]) => String(left).localeCompare(String(right)));
	return JSON.stringify(keys(a)) === JSON.stringify(keys(b));
}

class SmokepingStore {
	manifest = $state<SmokepingManifest | null>(null);
	summary = $state<SmokepingSummary | null>(null);
	sync = $state<SmokepingSync | null>(null);
	syncError = $state(false);
	syncNow = $state(Date.now() / 1000);
	syncFreshnessConfigured = syncFreshnessSeconds !== null;
	syncFuture = $derived(this.sync !== null && this.sync.completedAt > this.syncNow);
	syncStale = $derived(
		this.sync !== null && isSyncStale(this.sync.completedAt, this.syncNow, syncFreshnessSeconds)
	);
	loadingManifest = $state(true);
	loadingSummary = $state(true);
	refreshing = $state(false);
	manifestError = $state<string | null>(null);
	summaryError = $state<string | null>(null);

	activeNav = $state<NavId>('home');
	refreshInterval = $derived<RefreshInterval>(appState.state.refreshInterval);
	refreshTick = $state(0);

	navItems = $derived<NavItem[]>(buildNavItems(this.manifest));
	sidebarGroups = $derived<SidebarGroup[]>(this.manifest ? buildSidebarGroups(this.manifest) : []);

	probeSources = $derived<SmokepingSource[]>(
		this.manifest ? this.manifest.sources.filter((s) => s.id !== 'master') : []
	);

	sourceById = $derived.by(() => {
		const map = new Map<string, SmokepingSource>();
		if (this.manifest) {
			for (const s of this.manifest.sources) map.set(s.id, s);
		}
		return map;
	});

	targetById = $derived.by(() => {
		const map = new Map<string, SmokepingTarget>();
		if (this.manifest) {
			for (const t of this.manifest.targets) map.set(t.id, t);
		}
		return map;
	});

	sampleMap = $derived.by(() => {
		const map = new Map<string, SmokepingSample>();
		if (this.summary) {
			for (const s of this.summary.samples) {
				map.set(`${s.target}::${s.source}`, s);
			}
		}
		return map;
	});

	private loadedGeneration: string | null = null;
	private historyPlan:
		((manifest: SmokepingManifest, summary: SmokepingSummary) => SmokepingHistoryParams[]) | null =
		null;
	private planVersion = 0;

	registerHistoryPlan(
		plan: (manifest: SmokepingManifest, summary: SmokepingSummary) => SmokepingHistoryParams[]
	) {
		this.historyPlan = plan;
		this.planVersion++;
		return () => {
			if (this.historyPlan === plan) this.historyPlan = null;
			this.planVersion++;
		};
	}
	private loadedUntil = 0;
	private historyTracker = new HistoryTracker();
	private manifestController: AbortController | null = null;
	private summaryController: AbortController | null = null;
	private syncController: AbortController | null = null;
	private autoTimer: ReturnType<typeof setInterval> | null = null;
	private lastFetchAt = 0;
	private syncClock: ReturnType<typeof setInterval> | null = null;

	trackHistory() {
		this.loadedGeneration = null;
		return this.historyTracker.start();
	}

	async refreshAll(manual = false) {
		this.syncController?.abort();
		this.manifestController?.abort();
		this.summaryController?.abort();
		const controller = new AbortController();
		this.syncController = controller;
		this.manifestController = controller;
		this.summaryController = controller;
		const { signal } = controller;
		this.refreshing = true;
		let transaction: ReturnType<HistoryTracker['begin']> | null = null;
		let fetchingSync = false;
		let requireSync = false;
		try {
			for (let attempt = 0; attempt < 3; attempt++) {
				let sync: SmokepingSync | null = null;
				try {
					const metadata = await smokepingApi.getSync({ signal });
					if (!isValidSync(metadata)) throw new Error('Invalid sync metadata');
					sync = metadata;
					this.syncError = false;
				} catch (error) {
					if (signal.aborted || isCancelError(error)) return;
					if (requireSync) throw error;
					this.syncError = true;
				}
				if (signal.aborted) return;
				this.sync = sync;
				this.syncNow = Date.now() / 1000;
				this.lastFetchAt = Date.now();
				if (
					sync?.generation &&
					this.loadedGeneration === sync.generation &&
					Date.now() < this.loadedUntil
				) {
					if (manual) toast.info(t(this.syncStale ? 'toast.syncOverdue' : 'toast.upToDate'));
					return;
				}
				this.loadingManifest = !this.manifest;
				this.loadingSummary = !this.summary;
				const firstView = !this.summary;
				const startedAt = Date.now();
				const [manifest, summary] = await Promise.all([
					smokepingApi.getTargets({ signal }),
					smokepingApi.getSummary({ signal })
				]);
				if (signal.aborted) return;
				const topologyChanged = Boolean(
					(this.manifest && JSON.stringify(this.manifest) !== JSON.stringify(manifest)) ||
					(this.summary && !sameChartTopology(this.summary, summary))
				);
				const planVersion = this.planVersion;
				let prepared: Array<
					[SmokepingHistoryParams, Awaited<ReturnType<typeof smokepingApi.getHistory>>]
				> = [];
				if (topologyChanged && this.historyPlan) {
					clearPreparedHistory();
					const requests = this.historyPlan(manifest, summary);
					prepared = await Promise.all(
						requests.map(async (params) => [
							params,
							await smokepingApi.getHistory(params, { signal })
						])
					);
				} else if (topologyChanged) {
					throw new Error('Changed chart topology requires a fresh page load');
				}
				if (signal.aborted || planVersion !== this.planVersion)
					throw new Error('View changed during refresh');
				// Initial render needs the navigation tree to mount the visible charts.
				if (!this.manifest) this.manifest = manifest;
				transaction = this.historyTracker.begin();
				this.refreshTick++;
				if (!(await this.historyTracker.wait(tick, signal)))
					throw new Error('History refresh failed');
				if (signal.aborted) return;
				const historyVersion = this.historyTracker.version;
				if (sync?.generation) {
					fetchingSync = true;
					let current: SmokepingSync | null = null;
					try {
						current = await smokepingApi.getSync({ signal });
					} catch (error) {
						if (signal.aborted || isCancelError(error)) return;
					}
					if (signal.aborted) return;
					if (!isValidSync(current) || current.generation !== sync.generation) {
						this.historyTracker.discard(transaction);
						requireSync = true;
						transaction = null;
						fetchingSync = false;
						if (historyVersion !== this.historyTracker.version)
							throw new Error('View changed during refresh');
						if (attempt < 2) continue;
						throw new Error('Generation changed during refresh');
					}
					this.sync = current;
					fetchingSync = false;
				}
				if (historyVersion !== this.historyTracker.version)
					throw new Error('View changed during refresh');
				if (planVersion !== this.planVersion) throw new Error('View changed during refresh');
				installPreparedHistory(prepared);
				if (JSON.stringify(this.manifest) !== JSON.stringify(manifest)) this.manifest = manifest;
				this.summary = summary;
				this.historyTracker.commit(transaction);
				transaction = null;
				await tick();
				clearPreparedHistory();
				this.manifestError = null;
				this.summaryError = null;
				this.loadingManifest = false;
				this.loadingSummary = false;
				if (firstView) {
					// Summary-dependent charts mount only after the initial render.
					// Confirm them in a second pass before declaring the view complete.
					this.loadedGeneration = null;
					await tick();
					if (signal.aborted) return;
					if (attempt < 2) continue;
					throw new Error('Initial view could not be confirmed');
				}
				this.loadedGeneration = sync?.generation ?? null;
				this.loadedUntil = refreshDeadline(manifest, summary, startedAt);
				if (manual) toast.success(t('toast.updated'));
				return;
			}
		} catch (err) {
			if (signal.aborted || isCancelError(err)) return;
			this.loadedGeneration = null;
			if (fetchingSync) this.syncError = true;
			if (!this.manifest) this.manifestError = t('toast.refreshFailed');
			if (!this.summary) this.summaryError = t('toast.refreshFailed');
			if (manual) toast.error(t('toast.refreshFailed'));
		} finally {
			if (transaction) this.historyTracker.discard(transaction);
			if (!signal.aborted) {
				this.refreshing = false;
				this.loadingManifest = false;
				this.loadingSummary = false;
			}
		}
	}

	loadManifest() {
		this.syncController?.abort();
		this.refreshing = false;
		this.loadedGeneration = null;
		this.manifestController?.abort();
		const controller = new AbortController();
		this.manifestController = controller;

		this.loadingManifest = true;
		this.manifestError = null;

		smokepingApi
			.getTargets({ signal: controller.signal })
			.then((data) => {
				if (controller.signal.aborted) return;
				if (JSON.stringify(this.manifest) !== JSON.stringify(data)) this.manifest = data;
			})
			.catch((err: unknown) => {
				if (isCancelError(err)) return;
				this.manifestError = err instanceof Error ? err.message : 'Failed to load targets';
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					this.loadingManifest = false;
				}
			});
	}

	loadSummary(isRefresh = false, notify = false) {
		this.syncController?.abort();
		this.refreshing = false;
		this.loadedGeneration = null;
		this.summaryController?.abort();
		const controller = new AbortController();
		this.summaryController = controller;

		if (isRefresh && this.summary) {
			this.refreshing = true;
		} else {
			this.loadingSummary = true;
		}
		this.summaryError = null;

		smokepingApi
			.getSummary({ signal: controller.signal })
			.then((data) => {
				if (controller.signal.aborted) return;
				this.summary = data;
				this.lastFetchAt = Date.now();
				if (notify) {
					toast.success(t('toast.updated'));
				}
			})
			.catch((err: unknown) => {
				if (isCancelError(err)) return;
				const msg = err instanceof Error ? err.message : 'Failed to load summary';
				this.summaryError = msg;
				if (notify) {
					toast.error(msg);
				}
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					this.loadingSummary = false;
					this.refreshing = false;
				}
			});
	}

	setRefreshInterval(next: RefreshInterval) {
		appStore.getState().setRefreshInterval(next);
		this.scheduleAutoRefresh();
	}

	private stopAutoRefresh() {
		if (this.autoTimer !== null) {
			clearInterval(this.autoTimer);
			this.autoTimer = null;
		}
	}

	private scheduleAutoRefresh() {
		this.stopAutoRefresh();
		if (!isBrowser) return;

		const ms = REFRESH_MS[this.refreshInterval];
		if (ms <= 0) return;

		this.autoTimer = setInterval(() => {
			if (document.visibilityState === 'visible') {
				this.refreshAll(false);
			}
		}, ms);
	}

	init() {
		void this.refreshAll();
		this.scheduleAutoRefresh();
		if (isBrowser) this.syncClock = setInterval(() => (this.syncNow = Date.now() / 1000), 1000);

		const handleVisibility = () => {
			if (!isBrowser || document.visibilityState !== 'visible') return;
			const ms = REFRESH_MS[this.refreshInterval];
			if (ms > 0 && Date.now() - this.lastFetchAt >= ms) {
				this.refreshAll(false);
			}
		};

		if (isBrowser) {
			document.addEventListener('visibilitychange', handleVisibility);
		}

		return () => {
			this.stopAutoRefresh();
			this.manifestController?.abort();
			this.summaryController?.abort();
			this.syncController?.abort();
			if (this.syncClock !== null) clearInterval(this.syncClock);
			if (isBrowser) {
				document.removeEventListener('visibilitychange', handleVisibility);
			}
		};
	}

	setNav(nav: NavId) {
		this.activeNav = nav;
	}
}

export const smokepingStore = new SmokepingStore();
