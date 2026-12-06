import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import {
	isSyncStale,
	isValidSync,
	parseSyncFreshnessSeconds,
	shouldRefreshGeneration
} from './sync.js';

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

void describe('generation refresh', () => {
	void it('refreshes on a new generation, manual refresh, or an older server', () => {
		const first = { generation: 'a'.repeat(32) };
		assert.equal(shouldRefreshGeneration(first, first, false), false);
		assert.equal(shouldRefreshGeneration(first, { generation: 'b'.repeat(32) }, false), true);
		assert.equal(shouldRefreshGeneration(first, first, true), true);
		assert.equal(shouldRefreshGeneration(first, {}, false), true);
	});
});
