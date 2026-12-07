import { HttpError } from './http.js';

const limit = 3;
const maxWait = 5000;
const maxAttempts = 3;
let active = 0;
const queue: Array<() => void> = [];

function canceled() {
	return new HttpError({ message: 'Request canceled', isCanceled: true });
}

function acquire(signal?: AbortSignal): Promise<() => void> {
	return new Promise((resolve, reject) => {
		if (signal?.aborted) return reject(canceled());
		const run = () => {
			signal?.removeEventListener('abort', abort);
			active++;
			resolve(() => {
				active--;
				queue.shift()?.();
			});
		};
		const abort = () => {
			const index = queue.indexOf(run);
			if (index !== -1) queue.splice(index, 1);
			reject(canceled());
		};
		if (active < limit) run();
		else {
			queue.push(run);
			signal?.addEventListener('abort', abort, { once: true });
		}
	});
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		if (signal?.aborted) return reject(canceled());
		const timer = setTimeout(() => {
			signal?.removeEventListener('abort', abort);
			resolve();
		}, ms);
		const abort = () => {
			clearTimeout(timer);
			reject(canceled());
		};
		signal?.addEventListener('abort', abort, { once: true });
	});
}

export function retryDelay(value: string | undefined, attempt: number, now = Date.now()): number {
	if (value) {
		const trimmed = value.trim();
		if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
		if (/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s/i.test(trimmed)) {
			const date = Date.parse(trimmed);
			if (Number.isFinite(date)) return Math.max(0, date - now);
		}
	}
	return 250 * 2 ** attempt;
}

export async function historyRequest<T>(
	request: () => Promise<T>,
	signal?: AbortSignal
): Promise<T> {
	for (let attempt = 0; ; attempt++) {
		const release = await acquire(signal);
		let wait: number;
		try {
			if (signal?.aborted) throw canceled();
			return await request();
		} catch (error) {
			if (!(error instanceof HttpError) || error.status !== 503 || attempt + 1 >= maxAttempts)
				throw error;
			wait = retryDelay(error.retryAfter, attempt);
			if (wait > maxWait) throw error;
		} finally {
			release();
		}
		await delay(wait, signal);
	}
}
