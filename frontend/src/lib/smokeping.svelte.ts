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
	type SmokepingManifest,
	type SmokepingSample,
	type SmokepingSource,
	type SmokepingSummary,
	type SmokepingSync,
	type SmokepingTarget
} from './smokeping.js';
import { appState, appStore, type RefreshInterval } from './store.svelte.js';
import { toast } from './toast.svelte.js';
import {
	isSyncStale,
	isValidSync,
	parseSyncFreshnessSeconds,
	shouldRefreshGeneration
} from './sync.js';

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

	private manifestController: AbortController | null = null;
	private summaryController: AbortController | null = null;
	private syncController: AbortController | null = null;
	private autoTimer: ReturnType<typeof setInterval> | null = null;
	private lastFetchAt = 0;
	private syncClock: ReturnType<typeof setInterval> | null = null;

	loadSync(refresh = false, manual = false) {
		this.syncController?.abort();
		const controller = new AbortController();
		this.syncController = controller;
		smokepingApi
			.getSync({ signal: controller.signal })
			.then((data) => {
				if (controller.signal.aborted) return;
				if (!isValidSync(data)) throw new Error('Invalid sync metadata');
				const changed = shouldRefreshGeneration(this.sync, data, manual);
				this.sync = data;
				this.lastFetchAt = Date.now();
				if (refresh && changed) {
					this.loadManifest();
					this.loadSummary(true, manual);
					this.refreshTick += 1;
				}
				this.syncError = false;
				this.syncNow = Date.now() / 1000;
			})
			.catch((err: unknown) => {
				if (!isCancelError(err) && !controller.signal.aborted) {
					this.syncError = true;
					if (refresh) {
						this.loadManifest();
						this.loadSummary(true, manual);
						this.refreshTick += 1;
					}
				}
			});
	}

	loadManifest() {
		this.manifestController?.abort();
		const controller = new AbortController();
		this.manifestController = controller;

		this.loadingManifest = true;
		this.manifestError = null;

		smokepingApi
			.getTargets({ signal: controller.signal })
			.then((data) => {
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

	refreshAll(manual = false) {
		this.loadSync(true, manual);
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
		this.loadManifest();
		this.loadSummary();
		this.loadSync();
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
