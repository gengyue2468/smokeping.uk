import type { Component } from 'svelte';
import { siteConfig, type UiTheme } from '../config/index.js';
import {
	getThemeDescriptor,
	type ThemeBundle,
	type ThemeViewKey,
	type ThemeViewPropsMap
} from '../themes/index.js';
import { appState } from './store.svelte.js';
import { toast } from './toast.svelte.js';

type AnyViewComponent = Component<ThemeViewPropsMap[ThemeViewKey]>;

const ALL_VIEW_KEYS: ThemeViewKey[] = [
	'Home',
	'TargetView',
	'GroupView',
	'ChartView',
	'TargetFallback',
	'ErrorView'
];

class UiThemeLoader {
	bundle = $state<ThemeBundle | null>(getThemeDescriptor(appState.state.uiTheme).eager ?? null);
	views = $state<Partial<Record<ThemeViewKey, AnyViewComponent>>>({});
	error = $state<string | null>(null);
	private cache = new Map<UiTheme, ThemeBundle>(this.bundle ? [[this.bundle.id, this.bundle]] : []);
	private inFlight = new Map<UiTheme, Promise<ThemeBundle>>();
	private viewCache = new Map<string, AnyViewComponent>();
	private viewInFlight = new Map<string, Promise<AnyViewComponent>>();
	private activeRequest = 0;
	private requestedTheme: UiTheme = appState.state.uiTheme ?? siteConfig.defaults.uiTheme;

	private loadOnce(uiTheme: UiTheme): Promise<ThemeBundle> {
		const existing = this.inFlight.get(uiTheme);
		if (existing) return existing;

		const promise = getThemeDescriptor(uiTheme)
			.load()
			.then((loaded) => {
				this.cache.set(uiTheme, loaded);
				return loaded;
			})
			.finally(() => {
				this.inFlight.delete(uiTheme);
			});

		this.inFlight.set(uiTheme, promise);
		return promise;
	}

	private loadViewOnce<K extends ThemeViewKey>(
		uiTheme: UiTheme,
		key: K
	): Promise<Component<ThemeViewPropsMap[K]>> {
		const cacheKey = `${uiTheme}:${key}`;
		const cached = this.viewCache.get(cacheKey);
		if (cached) return Promise.resolve(cached as Component<ThemeViewPropsMap[K]>);

		const existing = this.viewInFlight.get(cacheKey);
		if (existing) return existing as Promise<Component<ThemeViewPropsMap[K]>>;

		const loader = getThemeDescriptor(uiTheme).views[key] as () => Promise<AnyViewComponent>;
		const promise = loader()
			.then((loaded) => {
				this.viewCache.set(cacheKey, loaded);
				return loaded;
			})
			.finally(() => {
				this.viewInFlight.delete(cacheKey);
			});

		this.viewInFlight.set(cacheKey, promise);
		return promise as Promise<Component<ThemeViewPropsMap[K]>>;
	}

	private cachedViewsFor(uiTheme: UiTheme): Partial<Record<ThemeViewKey, AnyViewComponent>> {
		const snapshot: Partial<Record<ThemeViewKey, AnyViewComponent>> = {};
		for (const key of ALL_VIEW_KEYS) {
			const cached = this.viewCache.get(`${uiTheme}:${key}`);
			if (cached) snapshot[key] = cached;
		}
		return snapshot;
	}

	getView<K extends ThemeViewKey>(key: K): Component<ThemeViewPropsMap[K]> | null {
		return (this.views[key] as Component<ThemeViewPropsMap[K]> | undefined) ?? null;
	}

	async ensureView<K extends ThemeViewKey>(
		key: K,
		uiTheme: UiTheme = this.bundle?.id ?? this.requestedTheme
	): Promise<Component<ThemeViewPropsMap[K]> | null> {
		const cacheKey = `${uiTheme}:${key}`;
		const cached = this.viewCache.get(cacheKey) as Component<ThemeViewPropsMap[K]> | undefined;
		if (cached) {
			if ((this.bundle?.id ?? this.requestedTheme) === uiTheme && this.views[key] !== cached) {
				this.views = { ...this.views, [key]: cached as AnyViewComponent };
			}
			return cached;
		}

		try {
			const loaded = await this.loadViewOnce(uiTheme, key);
			if ((this.bundle?.id ?? this.requestedTheme) === uiTheme) {
				this.views = { ...this.views, [key]: loaded as AnyViewComponent };
			}
			return loaded;
		} catch (err: unknown) {
			const message = err instanceof Error ? err.message : 'Failed to load view';
			toast.error(message);
			return null;
		}
	}

	async ensure(uiTheme: UiTheme, preloadView?: ThemeViewKey): Promise<ThemeBundle | null> {
		this.requestedTheme = uiTheme;
		const cached = this.cache.get(uiTheme);
		if (cached) {
			this.activeRequest += 1;
			this.bundle = cached;
			this.views = this.cachedViewsFor(uiTheme);
			this.error = null;
			if (preloadView) void this.ensureView(preloadView, uiTheme);
			return cached;
		}

		const requestId = ++this.activeRequest;
		this.error = null;
		const preloadPromise = preloadView
			? this.loadViewOnce(uiTheme, preloadView).catch(() => null)
			: null;

		try {
			const loaded = await this.loadOnce(uiTheme);
			if (requestId === this.activeRequest) {
				this.bundle = loaded;
				this.views = this.cachedViewsFor(uiTheme);
				if (preloadView && preloadPromise) {
					void preloadPromise.then((view) => {
						if (view && requestId === this.activeRequest && this.bundle?.id === uiTheme) {
							this.views = { ...this.views, [preloadView]: view as AnyViewComponent };
						}
					});
				}
			}
			return loaded;
		} catch (err: unknown) {
			if (requestId !== this.activeRequest) return null;
			const fallback = siteConfig.defaults.uiTheme;
			if (!this.bundle && uiTheme !== fallback) {
				try {
					const fallbackBundle = await this.loadOnce(fallback);
					if (requestId === this.activeRequest) {
						this.bundle = fallbackBundle;
						this.views = this.cachedViewsFor(fallback);
						if (preloadView) void this.ensureView(preloadView, fallback);
					}
					return fallbackBundle;
				} catch {
					// Fall through to expose error state
				}
			}
			this.error = err instanceof Error ? err.message : 'Failed to load theme';
			if (this.bundle) {
				toast.error(this.error);
			}
			return null;
		}
	}

	retry() {
		return this.ensure(this.requestedTheme);
	}
}

export const uiThemeLoader = new UiThemeLoader();

// Non-eager themes (e.g. legacy) used to wait for the layout's mount effect
// before their chunks were requested. Start at module evaluation instead, with
// the current route's view in parallel; the layout effect later de-duplicates
// against these in-flight loads.
if (typeof window !== 'undefined' && !uiThemeLoader.bundle) {
	const path = window.location.pathname;
	void uiThemeLoader.ensure(
		appState.state.uiTheme,
		path === '/' ? 'Home' : path.startsWith('/charts/') ? 'ChartView' : undefined
	);
}
