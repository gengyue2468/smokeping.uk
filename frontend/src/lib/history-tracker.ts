export class HistoryTracker {
	private entries = new Map<symbol, Promise<boolean>>();
	private revision = 0;

	get version() {
		return this.revision;
	}

	start() {
		const key = Symbol();
		let settle!: (success: boolean) => void;
		const result = new Promise<boolean>((resolve) => (settle = resolve));
		this.entries.set(key, result);
		this.revision++;
		return {
			finish: (success: boolean) => settle(success),
			cancel: () => {
				if (this.entries.delete(key)) this.revision++;
				settle(false);
			}
		};
	}

	async wait(flush: () => Promise<void>, signal: AbortSignal): Promise<boolean> {
		while (!signal.aborted) {
			await flush();
			const revision = this.revision;
			const results = await Promise.all(this.entries.values());
			await flush();
			if (revision === this.revision) return results.every(Boolean);
		}
		return false;
	}
}
