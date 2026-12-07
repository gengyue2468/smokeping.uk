import { siteConfig, type UiTheme } from '../config/index.js';
import { getThemeDescriptor, type ThemeBundle } from '../themes/index.js';
import { toast } from './toast.svelte.js';

class UiThemeLoader {
	bundle = $state<ThemeBundle | null>(null);
	error = $state<string | null>(null);
	private cache = new Map<UiTheme, ThemeBundle>();
	private inFlight = new Map<UiTheme, Promise<ThemeBundle>>();
	private activeRequest = 0;
	private requestedTheme: UiTheme = siteConfig.defaults.uiTheme;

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

	async ensure(uiTheme: UiTheme): Promise<ThemeBundle | null> {
		this.requestedTheme = uiTheme;
		const cached = this.cache.get(uiTheme);
		if (cached) {
			this.activeRequest += 1;
			this.bundle = cached;
			this.error = null;
			return cached;
		}

		const requestId = ++this.activeRequest;
		this.error = null;
		try {
			const loaded = await this.loadOnce(uiTheme);
			if (requestId === this.activeRequest) {
				this.bundle = loaded;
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
