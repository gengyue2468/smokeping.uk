import { isCancelError } from '../api/http.js';
import { t } from './i18n.svelte.js';
import {
	buildNavItems,
	buildSidebarGroups,
	type NavId,
	type NavItem,
	type SidebarGroup
} from '../utils/navigation.js';
import {
	smokepingApi,
	type SmokepingManifest,
	type SmokepingSample,
	type SmokepingSource,
	type SmokepingSummary,
	type SmokepingSync,
	type SmokepingTarget
} from '../api/smokeping.js';
import { appState, appStore, type RefreshInterval } from './store.svelte.js';
import { getThemeDescriptor } from '../themes/index.js';
import { toast } from './toast.svelte.js';
import { isSyncStale, isValidSync, parseSyncFreshnessSeconds } from '../api/sync.js';

export type { RefreshInterval };

const REFRESH_MS: Record<RefreshInterval, number> = {
	off: 0,
	'30s': 30_000,
	'1m': 60_000,
	'5m': 300_000
};
const isBrowser = typeof window !== 'undefined';
const CACHE_KEY = 'smokeping:cache:v1';
const CACHE_MAX_AGE_SECONDS = 30 * 60;

function readCache(): { manifest: SmokepingManifest; summary: SmokepingSummary } | null {
	if (!isBrowser) return null;
	try {
		const raw = localStorage.getItem(CACHE_KEY);
		if (!raw) return null;
		const data = JSON.parse(raw) as { manifest?: SmokepingManifest; summary?: SmokepingSummary };
		if (!data.manifest || !data.summary || !Array.isArray(data.manifest.targets)) return null;
		if (Date.now() / 1000 - data.summary.generatedAt > CACHE_MAX_AGE_SECONDS) return null;
		return { manifest: data.manifest, summary: data.summary };
	} catch {
		return null;
	}
}

function writeCache(manifest: SmokepingManifest, summary: SmokepingSummary) {
	try {
		localStorage.setItem(CACHE_KEY, JSON.stringify({ manifest, summary }));
	} catch {
		// Best effort: quota or privacy mode.
	}
}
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
	pollTick = $state(0);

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
	private refreshController: AbortController | null = null;
	private manifestController: AbortController | null = null;
	private summaryController: AbortController | null = null;
	private autoTimer: ReturnType<typeof setInterval> | null = null;
	private lastFetchAt = 0;
	private syncClock: ReturnType<typeof setInterval> | null = null;

	constructor() {
		// Paint the last known data right away; refreshAll() then revalidates it.
		const cached = readCache();
		if (cached) {
			this.manifest = cached.manifest;
			this.summary = cached.summary;
			this.loadingManifest = false;
			this.loadingSummary = false;
		}
	}

	async refreshAll(manual = false) {
		this.refreshController?.abort();
		this.manifestController?.abort();
		this.summaryController?.abort();
		const controller = new AbortController();
		this.refreshController = controller;
		const { signal } = controller;

		this.refreshing = true;
		try {
			const isInitialLoad = !this.manifest || !this.summary;
			let sync: SmokepingSync | null = null;
			let manifest: SmokepingManifest;
			let summary: SmokepingSummary;

			const fetchSync = async (): Promise<SmokepingSync | null> => {
				try {
					const metadata = await smokepingApi.getSync({ signal });
					if (!isValidSync(metadata)) throw new Error('Invalid sync metadata');
					this.syncError = false;
					return metadata;
				} catch (err) {
					if (signal.aborted || isCancelError(err)) return null;
					this.syncError = true;
					return null;
				}
			};

			if (isInitialLoad) {
				this.loadingManifest = !this.manifest;
				this.loadingSummary = !this.summary;

				// On cold start, fetch sync, targets, and summary in parallel to avoid an extra RTT
				const [syncResult, manifestResult, summaryResult] = await Promise.all([
					fetchSync(),
					smokepingApi.getTargets({ signal }),
					smokepingApi.getSummary({ signal })
				]);
				if (signal.aborted) return;

				sync = syncResult;
				manifest = manifestResult;
				summary = summaryResult;
				this.sync = sync;
				this.syncNow = Date.now() / 1000;
				this.lastFetchAt = Date.now();
			} else {
				// On subsequent refreshes, check sync metadata first to skip unchanged generations
				sync = await fetchSync();
				if (signal.aborted) return;

				this.sync = sync;
				this.syncNow = Date.now() / 1000;
				this.lastFetchAt = Date.now();

				const summaryStaleWindow = this.manifest?.step || 300;
				const summaryExpired =
					this.summary !== null && this.syncNow - this.summary.generatedAt >= summaryStaleWindow;

				if (
					sync?.generation &&
					this.loadedGeneration === sync.generation &&
					this.manifest &&
					this.summary &&
					!summaryExpired
				) {
					this.pollTick += 1;
					if (manual) {
						toast.info(t(this.syncStale ? 'toast.syncOverdue' : 'toast.upToDate'));
					}
					return;
				}

				[manifest, summary] = await Promise.all([
					smokepingApi.getTargets({ signal }),
					smokepingApi.getSummary({ signal })
				]);
				if (signal.aborted) return;
			}

			if (JSON.stringify(this.manifest) !== JSON.stringify(manifest)) {
				this.manifest = manifest;
			}
			this.summary = summary;
			writeCache(manifest, summary);
			this.manifestError = null;
			this.summaryError = null;
			this.loadedGeneration = sync?.generation ?? null;
			this.refreshTick += 1;
			this.pollTick += 1;

			if (manual) {
				toast.success(t('toast.updated'));
			}
		} catch (err: unknown) {
			if (signal.aborted || isCancelError(err)) return;
			this.loadedGeneration = null;
			const msg = err instanceof Error ? err.message : t('toast.refreshFailed');
			if (!this.manifest) this.manifestError = msg;
			if (!this.summary) this.summaryError = msg;
			if (manual) toast.error(t('toast.refreshFailed'));
		} finally {
			if (!signal.aborted) {
				this.refreshing = false;
				this.loadingManifest = false;
				this.loadingSummary = false;
			}
		}
	}

	loadManifest() {
		this.refreshController?.abort();
		this.manifestController?.abort();
		this.loadedGeneration = null;
		const controller = new AbortController();
		this.manifestController = controller;

		this.loadingManifest = true;
		this.manifestError = null;

		smokepingApi
			.getTargets({ signal: controller.signal })
			.then((data) => {
				if (controller.signal.aborted) return;
				if (JSON.stringify(this.manifest) !== JSON.stringify(data)) {
					this.manifest = data;
				}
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
		this.refreshController?.abort();
		this.summaryController?.abort();
		this.loadedGeneration = null;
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
				if (notify) toast.success(t('toast.updated'));
			})
			.catch((err: unknown) => {
				if (isCancelError(err)) return;
				const msg = err instanceof Error ? err.message : 'Failed to load summary';
				this.summaryError = msg;
				if (notify) toast.error(msg);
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
				if (getThemeDescriptor(appState.state.uiTheme).fullPageRefresh) {
					window.location.reload();
					return;
				}
				void this.refreshAll(false);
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
				if (getThemeDescriptor(appState.state.uiTheme).fullPageRefresh) {
					window.location.reload();
					return;
				}
				void this.refreshAll(false);
			}
		};

		if (isBrowser) {
			document.addEventListener('visibilitychange', handleVisibility);
		}

		return () => {
			this.stopAutoRefresh();
			this.refreshController?.abort();
			this.manifestController?.abort();
			this.summaryController?.abort();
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
