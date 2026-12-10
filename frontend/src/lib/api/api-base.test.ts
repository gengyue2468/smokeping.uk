import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveApiBase } from './api-base.ts';

void test('development always uses the local proxy', () => {
	assert.equal(resolveApiBase('https://api.smokeping.uk', true), '/api');
});

void test('production supports same-origin and independent API bases', () => {
	assert.equal(resolveApiBase(undefined, false), '/api');
	assert.equal(resolveApiBase('/api/', false), '/api');
	assert.equal(resolveApiBase('/', false), '');
	assert.equal(resolveApiBase('https://api.smokeping.uk/', false), 'https://api.smokeping.uk');
	assert.equal(
		resolveApiBase('https://api.smokeping.uk/api/', false),
		'https://api.smokeping.uk/api'
	);
});

void test('rejects invalid and unsafe bases', () => {
	for (const value of [
		'//evil.example',
		'/\\evil.example',
		'api',
		'javascript:alert(1)',
		'https://user:pass@example.com',
		'https://example.com/api?token=x',
		'/api#fragment'
	]) {
		assert.throws(() => resolveApiBase(value, false), value);
	}
});
