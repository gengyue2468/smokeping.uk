import type { UiTheme } from '../config/index.js';
import { getThemeDescriptor, type ThemeBundle } from '../themes/index.js';

class UiThemeLoader {
	bundle = $state<ThemeBundle | null>(null);
	private cache = new Map<UiTheme, ThemeBundle>();
	private activeRequest = 0;

	async ensure(uiTheme: UiTheme): Promise<ThemeBundle> {
		const cached = this.cache.get(uiTheme);
		if (cached) {
			this.bundle = cached;
			return cached;
		}

		const requestId = ++this.activeRequest;
		const loaded = await getThemeDescriptor(uiTheme).load();
		this.cache.set(uiTheme, loaded);
		if (requestId === this.activeRequest) {
			this.bundle = loaded;
		}
		return loaded;
	}
}

export const uiThemeLoader = new UiThemeLoader();
