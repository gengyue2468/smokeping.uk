import { extractErrorCode, formatError, isCancelError } from '../api/http.js';
import {
	buildNavItems,
	buildSidebarGroups,
	type NavItem,
	type SidebarGroup
} from '../utils/navigation.js';
import {
	isValidSync,
	smokepingApi,
	type SmokepingManifest,
	type SmokepingSample,
	type SmokepingSource,
	type SmokepingSummary,
	type SmokepingSync,
	type SmokepingTarget
} from '../api/smokeping.js';
import { appState, type RefreshInterval } from './store.svelte.js';

const REFRESH_MS: Record<RefreshInterval, number> = {
	off: 0,
	'30s': 30_000,
	'1m': 60_000,
	'5m': 300_000
};
const isBrowser = typeof window !== 'undefined';
const CACHE_KEY = 'smokeping:cache:v1';
const CACHE_MAX_AGE_SECONDS = 30 * 60;
const CACHE_WRITE_INTERVAL_MS = 30_000;
const CACHE_IDLE_TIMEOUT_MS = 2_000;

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

class SmokepingStore {
	manifest = $state<SmokepingManifest | null>(null);
	summary = $state<SmokepingSummary | null>(null);
	loadingManifest = $state(true);
	loadingSummary = $state(true);
	manifestError = $state<string | null>(null);
	summaryError = $state<string | null>(null);
	errorCode = $state<string | null>(null);
	errorMessage = $derived(this.manifestError ?? this.summaryError);
	lastUpdatedAt = $state<number | null>(null);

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
	private manifestJson: string | null = null;
	private cacheDirty = false;
	private cacheTimer: ReturnType<typeof setTimeout> | null = null;
	private cacheIdleCancel: (() => void) | null = null;
	private lastCacheWriteAt = 0;

	constructor() {
		// Paint the last known data right away; refreshAll() then revalidates it.
		const cached = readCache();
		if (cached) {
			this.manifest = cached.manifest;
			this.summary = cached.summary;
			this.lastUpdatedAt = cached.summary.generatedAt;
			this.loadingManifest = false;
			this.loadingSummary = false;
		}
	}

	private setManifest(next: SmokepingManifest) {
		if (!this.manifest) {
			this.manifest = next;
			return;
		}
		if (this.manifest === next) return;
		this.manifestJson ??= JSON.stringify(this.manifest);
		const nextJson = JSON.stringify(next);
		if (nextJson === this.manifestJson) return;
		this.manifest = next;
		this.manifestJson = nextJson;
	}

	private writeCacheNow() {
		if (!this.cacheDirty || !this.manifest || !this.summary || !isBrowser) return;
		this.cacheDirty = false;
		this.lastCacheWriteAt = Date.now();
		try {
			localStorage.setItem(
				CACHE_KEY,
				JSON.stringify({ manifest: this.manifest, summary: this.summary })
			);
		} catch {
			// Best effort: quota or privacy mode.
		}
	}

	private queueCacheWrite() {
		if (!isBrowser || this.cacheIdleCancel !== null) return;
		const write = () => {
			this.cacheIdleCancel = null;
			this.writeCacheNow();
		};
		if (typeof window.requestIdleCallback === 'function') {
			const id = window.requestIdleCallback(write, { timeout: CACHE_IDLE_TIMEOUT_MS });
			this.cacheIdleCancel = () => window.cancelIdleCallback(id);
		} else {
			const id = window.setTimeout(write, 0);
			this.cacheIdleCancel = () => window.clearTimeout(id);
		}
	}

	private scheduleCacheWrite() {
		if (!isBrowser) return;
		this.cacheDirty = true;
		if (this.cacheTimer !== null || this.cacheIdleCancel !== null) return;
		const wait = Math.max(0, CACHE_WRITE_INTERVAL_MS - (Date.now() - this.lastCacheWriteAt));
		if (wait === 0) {
			this.queueCacheWrite();
			return;
		}
		this.cacheTimer = setTimeout(() => {
			this.cacheTimer = null;
			if (this.cacheDirty && this.manifest && this.summary) this.queueCacheWrite();
		}, wait);
	}

	flushCache() {
		if (this.cacheTimer !== null) {
			clearTimeout(this.cacheTimer);
			this.cacheTimer = null;
		}
		this.cacheIdleCancel?.();
		this.cacheIdleCancel = null;
		this.writeCacheNow();
	}

	async refreshAll() {
		this.refreshController?.abort();
		this.manifestController?.abort();
		this.summaryController?.abort();
		const controller = new AbortController();
		this.refreshController = controller;
		const { signal } = controller;

		try {
			const isInitialLoad = !this.manifest || !this.summary;
			let sync: SmokepingSync | null = null;
			let manifest: SmokepingManifest;
			let summary: SmokepingSummary;

			const fetchSync = async (): Promise<SmokepingSync | null> => {
				try {
					const metadata = await smokepingApi.getSync({ signal });
					return isValidSync(metadata) ? metadata : null;
				} catch {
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
				this.lastFetchAt = Date.now();
			} else {
				// On subsequent refreshes, check sync metadata first to skip unchanged generations
				sync = await fetchSync();
				if (signal.aborted) return;

				this.lastFetchAt = Date.now();
				const now = Date.now() / 1000;
				const summaryStaleWindow = this.manifest?.step || 300;
				const summaryExpired =
					this.summary !== null && now - this.summary.generatedAt >= summaryStaleWindow;

				const generationUnchanged = !!(
					sync?.generation &&
					this.loadedGeneration === sync.generation &&
					this.manifest
				);
				if (generationUnchanged && this.summary && !summaryExpired) {
					this.pollTick += 1;
					return;
				}

				if (generationUnchanged && this.manifest) {
					summary = await smokepingApi.getSummary({ signal });
					if (signal.aborted) return;
					manifest = this.manifest;
				} else {
					[manifest, summary] = await Promise.all([
						smokepingApi.getTargets({ signal }),
						smokepingApi.getSummary({ signal })
					]);
					if (signal.aborted) return;
				}
			}

			this.setManifest(manifest);
			this.summary = summary;
			this.lastUpdatedAt = summary.generatedAt;
			this.scheduleCacheWrite();
			this.manifestError = null;
			this.summaryError = null;
			this.loadedGeneration = sync?.generation ?? null;
			this.refreshTick += 1;
			this.pollTick += 1;
		} catch (err: unknown) {
			if (signal.aborted || isCancelError(err)) return;
			this.loadedGeneration = null;
			const msg = formatError(err, 'Failed to refresh');
			this.errorCode = extractErrorCode(err);
			if (!this.manifest) this.manifestError = msg;
			if (!this.summary) this.summaryError = msg;
		} finally {
			if (!signal.aborted) {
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
				this.setManifest(data);
				if (this.summary) this.scheduleCacheWrite();
			})
			.catch((err: unknown) => {
				if (isCancelError(err)) return;
				this.errorCode = extractErrorCode(err);
				this.manifestError = formatError(err, 'Failed to load targets');
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					this.loadingManifest = false;
				}
			});
	}

	loadSummary() {
		this.refreshController?.abort();
		this.summaryController?.abort();
		this.loadedGeneration = null;
		const controller = new AbortController();
		this.summaryController = controller;

		this.loadingSummary = true;
		this.summaryError = null;

		smokepingApi
			.getSummary({ signal: controller.signal })
			.then((data) => {
				if (controller.signal.aborted) return;
				this.summary = data;
				this.lastUpdatedAt = data.generatedAt;
				this.lastFetchAt = Date.now();
				if (this.manifest) this.scheduleCacheWrite();
			})
			.catch((err: unknown) => {
				if (isCancelError(err)) return;
				this.errorCode = extractErrorCode(err);
				this.summaryError = formatError(err, 'Failed to load summary');
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					this.loadingSummary = false;
				}
			});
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
				void this.refreshAll();
			}
		}, ms);
	}

	init() {
		void this.refreshAll();
		this.scheduleAutoRefresh();

		const handleVisibility = () => {
			if (!isBrowser) return;
			if (document.visibilityState === 'hidden') {
				this.flushCache();
				return;
			}
			if (document.visibilityState !== 'visible') return;
			const ms = REFRESH_MS[this.refreshInterval];
			if (ms > 0 && Date.now() - this.lastFetchAt >= ms) {
				void this.refreshAll();
			}
		};
		const handlePageHide = () => this.flushCache();

		if (isBrowser) {
			document.addEventListener('visibilitychange', handleVisibility);
			window.addEventListener('pagehide', handlePageHide);
		}

		return () => {
			this.stopAutoRefresh();
			this.refreshController?.abort();
			this.manifestController?.abort();
			this.summaryController?.abort();
			if (isBrowser) {
				document.removeEventListener('visibilitychange', handleVisibility);
				window.removeEventListener('pagehide', handlePageHide);
				this.flushCache();
			}
		};
	}

	retry() {
		this.manifestError = null;
		this.summaryError = null;
		this.errorCode = null;
		this.loadingManifest = !this.manifest;
		this.loadingSummary = !this.summary;
		void this.refreshAll();
	}
}

export const smokepingStore = new SmokepingStore();
