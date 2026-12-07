export class HistoryTracker {
	private entries = new Map<symbol, Promise<boolean>>();
	private revision = 0;
	private transaction: { commits: Array<() => void>; active: boolean } | null = null;

	get version() {
		return this.revision;
	}

	begin() {
		this.discard();
		this.transaction = { commits: [], active: true };
		return this.transaction;
	}

	commit(transaction: NonNullable<HistoryTracker['transaction']>) {
		if (this.transaction !== transaction) return;
		this.transaction = null;
		if (!transaction) return;
		transaction.active = false;
		for (const commit of transaction.commits) commit();
	}

	discard(transaction = this.transaction) {
		if (this.transaction !== transaction) return;
		if (this.transaction) this.transaction.active = false;
		this.transaction = null;
	}

	start() {
		const key = Symbol();
		const transaction = this.transaction;
		let settle!: (success: boolean) => void;
		const result = new Promise<boolean>((resolve) => (settle = resolve));
		this.entries.set(key, result);
		this.revision++;
		return {
			finish: (success: boolean, commit?: () => void) => {
				if (success && commit) {
					if (!transaction) commit();
					else if (transaction.active) transaction.commits.push(commit);
				}
				settle(success);
			},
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
			let abort!: () => void;
			const aborted = new Promise<null>((resolve) => {
				abort = () => resolve(null);
				signal.addEventListener('abort', abort, { once: true });
			});
			const results = await Promise.race([Promise.all(this.entries.values()), aborted]);
			signal.removeEventListener('abort', abort);
			if (!results) return false;
			await flush();
			if (revision === this.revision) return results.every(Boolean);
		}
		return false;
	}
}
