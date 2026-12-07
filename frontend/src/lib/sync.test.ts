import { HistoryTracker } from './history-tracker.js';
import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { isSyncStale, isValidSync, parseSyncFreshnessSeconds } from './sync.js';

void describe('sync metadata', () => {
	void it('accepts only version 1 with a positive integer timestamp', () => {
		assert.equal(isValidSync({ version: 1, completedAt: 123, extra: true }), true);
		for (const value of [
			null,
			{},
			{ version: 2, completedAt: 123 },
			{ version: 1, completedAt: 0 },
			{ version: 1, completedAt: 1.5 }
		]) {
			assert.equal(isValidSync(value), false);
		}
	});

	void it('uses only an explicitly configured positive freshness threshold', () => {
		for (const value of [undefined, '', '0', '-1', 'invalid', 'Infinity']) {
			assert.equal(parseSyncFreshnessSeconds(value), null);
		}
		assert.equal(parseSyncFreshnessSeconds('300'), 300);
		assert.equal(isSyncStale(100, 401, 300), true);
		assert.equal(isSyncStale(100, 400, 300), false);
		assert.equal(isSyncStale(100, 1000, null), false);
	});
});

void describe('active history tracking', () => {
	void it('waits for all active charts and reports failures', async () => {
		const tracker = new HistoryTracker();
		const a = tracker.start();
		const b = tracker.start();
		const wait = tracker.wait(async () => {}, new AbortController().signal);
		a.finish(true);
		b.finish(false);
		assert.equal(await wait, false);
		a.cancel();
		b.cancel();
		const next = tracker.start();
		const retry = tracker.wait(async () => {}, new AbortController().signal);
		next.finish(true);
		assert.equal(await retry, true);
	});
	void it('discards a cancelled request and waits for its replacement', async () => {
		const tracker = new HistoryTracker();
		const old = tracker.start();
		const wait = tracker.wait(async () => {}, new AbortController().signal);
		await Promise.resolve();
		old.cancel();
		const current = tracker.start();
		current.finish(true);
		assert.equal(await wait, true);
	});
});

void describe('history staging', () => {
	void it('commits only the current transaction and discards cancelled results', () => {
		const tracker = new HistoryTracker();
		let value = 0;
		const first = tracker.begin();
		const old = tracker.start();
		old.finish(true, () => (value = 1));
		assert.equal(value, 0);
		const second = tracker.begin();
		tracker.discard(first);
		const current = tracker.start();
		current.finish(true, () => (value = 2));
		tracker.commit(second);
		assert.equal(value, 2);
	});
});
