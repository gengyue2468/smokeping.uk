import { isCancelError } from './http.js';
import { t } from './i18n.svelte.js';
import { buildSidebarGroups, type NavId, type SidebarGroup } from './navigation.js';
import {
	smokepingApi,
	type SmokepingManifest,
	type SmokepingSample,
	type SmokepingSource,
	type SmokepingSummary,
	type SmokepingTarget
} from './smokeping.js';
import { toast } from './toast.svelte.js';

export type RefreshInterval = 'off' | '30s' | '1m' | '5m';

const REFRESH_KEY = 'smokeping:refreshInterval';
const REFRESH_MS: Record<RefreshInterval, number> = {
	off: 0,
	'30s': 30_000,
	'1m': 60_000,
	'5m': 300_000
};
const isBrowser = typeof window !== 'undefined';

function isRefreshInterval(val: string | null): val is RefreshInterval {
	return val === 'off' || val === '30s' || val === '1m' || val === '5m';
}

class SmokepingStore {
	manifest = $state<SmokepingManifest | null>(null);
	summary = $state<SmokepingSummary | null>(null);
	loadingManifest = $state(true);
	loadingSummary = $state(true);
	refreshing = $state(false);
	manifestError = $state<string | null>(null);
	summaryError = $state<string | null>(null);

	activeNav = $state<NavId>('home');
	refreshInterval = $state<RefreshInterval>('5m');
	refreshTick = $state(0);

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
	private autoTimer: ReturnType<typeof setInterval> | null = null;
	private lastFetchAt = 0;

	loadManifest() {
		this.manifestController?.abort();
		const controller = new AbortController();
		this.manifestController = controller;

		this.loadingManifest = true;
		this.manifestError = null;

		smokepingApi
			.getTargets({ signal: controller.signal })
			.then((data) => {
				this.manifest = data;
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
		this.loadSummary(true, manual);
		this.refreshTick += 1;
	}

	setRefreshInterval(next: RefreshInterval) {
		this.refreshInterval = next;
		if (isBrowser) {
			localStorage.setItem(REFRESH_KEY, next);
		}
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
		if (isBrowser) {
			const stored = localStorage.getItem(REFRESH_KEY);
			if (isRefreshInterval(stored)) {
				this.refreshInterval = stored;
			}
		}

		this.loadManifest();
		this.loadSummary();
		this.scheduleAutoRefresh();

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
