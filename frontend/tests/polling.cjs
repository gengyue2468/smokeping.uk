const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async () => {
	const browser = await chromium.launch({
		executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
		args: ['--no-sandbox']
	});
	const page = await browser.newPage();
	let generation = 'a'.repeat(32),
		history = [];
	let completedAt = Math.floor(Date.now() / 1000);
	let holdSync = null,
		heldSync = null;
	let holdHistory = null,
		heldHistory = null;
	let failHistory = false,
		syncRequests = 0,
		failSummary = false,
		failSync = false,
		flipSync = 0,
		retryMode = false;
	const retriedRanges = new Set();
	let ranking = [];
	const manifest = {
		version: 1,
		step: 300,
		pings: 2,
		sources: [
			{ id: 'master', name: 'Master', color: null },
			{ id: 'agent', name: 'Agent', color: null }
		],
		targets: [
			{
				id: 'group.target',
				parent: 'group',
				menu: 'target',
				title: 'target',
				probe: 'FPing',
				step: 300,
				pings: 2,
				sources: ['master', 'agent'],
				host: 'example.test'
			}
		],
		ranges: { '3h': 10800, '10h': 36000, '30h': 108000, '10d': 864000, '360d': 31104000 },
		archives: [],
		presentation: { overviewSeconds: 10800, detailRanges: [], charts: [] },
		chartLimits: {}
	};
	await page.route('**/api/smokeping/**', async (route) => {
		const u = new URL(route.request().url());
		let data;
		if (u.pathname.endsWith('/sync')) {
			syncRequests++;
			if (failSync) return route.fulfill({ status: 503, json: { error: 'unavailable' } });
			data = { version: 1, completedAt, generation };
			if (flipSync > 0) {
				flipSync--;
				generation = generation === 'a'.repeat(32) ? 'b'.repeat(32) : 'a'.repeat(32);
			}
			if (holdSync) {
				const pending = holdSync;
				holdSync = null;
				heldSync();
				await pending;
			}
		} else if (u.pathname.endsWith('/targets')) data = manifest;
		else if (u.pathname.endsWith('/summary')) {
			if (failSummary) return route.fulfill({ status: 500, json: { error: 'unavailable' } });
			data = {
				version: 1,
				generatedAt: Math.floor(Date.now() / 1000),
				marker: generation,
				samples: [],
				charts: { loss: ranking }
			};
		} else {
			history.push(u.search);
			if (retryMode && !retriedRanges.has(u.searchParams.get('range'))) {
				retriedRanges.add(u.searchParams.get('range'));
				return route.fulfill({
					status: 503,
					headers: { 'Retry-After': '0' },
					json: { error: 'busy' }
				});
			}
			if (holdHistory) {
				const pending = holdHistory;
				holdHistory = null;
				heldHistory();
				await pending;
			}
			if (failHistory) return route.fulfill({ status: 500, json: { error: 'unavailable' } });
			data = {
				version: 1,
				target: 'group.target',
				start: 0,
				end: 1000,
				cf: 'AVERAGE',
				pings: 2,
				columns: [],
				series: []
			};
		}
		try {
			await route.fulfill({ json: data });
		} catch (error) {
			if (
				!String(error).includes('Target closed') &&
				!String(error).includes('Request is already handled')
			)
				throw error;
		}
	});
	page.on('pageerror', (err) => console.log('pageerror', err.message));
	await page.goto(
		(process.env.TEST_BASE_URL || 'http://127.0.0.1:43811') + '/targets/group/target',
		{ waitUntil: 'networkidle' }
	);
	await page.waitForTimeout(3000);
	if (history.length < 1) throw Error('initial history count: ' + history.length);
	const initialCount = history.length;
	console.log('initial', history);
	const refresh = (manual = false) =>
		page.evaluate(async (manual) => {
			const m = await import('/src/lib/smokeping.svelte.ts');
			await m.smokepingStore.refreshAll(manual);
		}, manual);
	await refresh();
	await page.waitForTimeout(1000);
	if (history.length !== initialCount) throw Error('same generation refetched history');

	console.log('same', history);
	await page.evaluate(() => {
		window.__realNow = Date.now;
		Date.now = () => window.__realNow() + 31000;
	});
	await refresh();
	await page.evaluate(() => {
		Date.now = window.__realNow;
	});
	if (history.length !== initialCount + 1)
		throw Error('same generation did not refresh after time window');
	console.log('same generation time window passed');
	generation = 'b'.repeat(32);
	await refresh();
	await page.waitForTimeout(1000);
	if (history.length !== initialCount + 2)
		throw Error('new generation history count: ' + history.length);
	console.log('new', history);
	await page.evaluate(async () => {
		let m = await import('/src/lib/store.svelte.ts');
		m.appStore.getState().setPreferredSource('agent');
	});
	await page.waitForTimeout(1000);
	if (!history.at(-1).includes('sources=agent&'))
		throw Error('source change did not refresh history');
	console.log('source', history);
	await refresh(false);
	const count = history.length;
	const beforeSync = syncRequests;
	await refresh(true);
	if (history.length !== count || syncRequests !== beforeSync + 1)
		throw Error('manual same-generation refresh did not stay lightweight');
	if (!(await page.getByText('Already up to date', { exact: true }).count()))
		throw Error('missing up-to-date toast');
	completedAt = 123;
	await refresh(true);
	if (!(await page.getByText('Sync is overdue', { exact: true }).count()))
		throw Error('missing overdue toast');
	completedAt = Math.floor(Date.now() / 1000);
	generation = 'c'.repeat(32);
	failHistory = true;
	await refresh(true);
	if (!(await page.getByText('Failed to refresh', { exact: true }).count()))
		throw Error('history failure not reported');
	const failedCount = history.length;
	failHistory = false;
	await refresh(false);
	if (history.length <= failedCount) throw Error('same generation history failure was not retried');
	await refresh(true);
	if (!(await page.getByText('Already up to date', { exact: true }).count()))
		throw Error('successful retry not acknowledged');
	generation = 'd'.repeat(32);
	failSummary = true;
	await refresh(true);
	if (!(await page.getByText('Failed to refresh', { exact: true }).count()))
		throw Error('summary failure not reported');
	failSummary = false;
	await refresh(true);
	if (!(await page.getByText('Updated', { exact: true }).count()))
		throw Error('retry did not report updated');
	generation = '1'.repeat(32);
	let releaseHistory;
	const historyHeld = new Promise((resolve) => (heldHistory = resolve));
	holdHistory = new Promise((resolve) => (releaseHistory = resolve));
	const activeRefresh = refresh(true);
	await historyHeld;
	const loaded = await page.evaluate(
		async () => (await import('/src/lib/smokeping.svelte.ts')).smokepingStore.loadedGeneration
	);
	if (loaded === generation) throw Error('generation confirmed before history completed');
	await page.evaluate(async () =>
		(await import('/src/lib/store.svelte.ts')).appStore.getState().setPreferredSource('master')
	);
	await page.waitForTimeout(500);
	releaseHistory();
	await activeRefresh;
	if (!history.at(-1).includes('sources=master&'))
		throw Error('source change not reflected in history');
	generation = 'e'.repeat(32);
	let release;
	const held = new Promise((resolve) => (heldSync = resolve));
	holdSync = new Promise((resolve) => (release = resolve));
	const oldRefresh = refresh(true);
	await held;
	generation = 'f'.repeat(32);
	await refresh(false);
	release();
	await oldRefresh;
	const currentGeneration = await page.evaluate(
		async () => (await import('/src/lib/smokeping.svelte.ts')).smokepingStore.sync?.generation
	);
	if (currentGeneration !== generation)
		throw Error('overlapping response replaced newer generation');
	generation = undefined;
	const legacyCount = history.length;
	await refresh(true);
	await refresh(true);
	if (history.length < legacyCount + 2)
		throw Error('legacy server did not refresh on each request');

	generation = '3'.repeat(32);
	flipSync = 1;
	const beforeFlip = history.length;
	await refresh(true);
	if (history.length < beforeFlip + 2) throw Error('generation flip did not retry');
	let observed = await page.evaluate(async () => {
		const store = (await import('/src/lib/smokeping.svelte.ts')).smokepingStore;
		return { loaded: store.loadedGeneration, summary: store.summary.marker };
	});
	if (observed.loaded !== generation || observed.summary !== generation)
		throw Error('generation flip did not converge');
	const previousSummary = observed.summary;
	generation = '3'.repeat(32);
	flipSync = 6;
	const beforeChurn = history.length;
	await refresh(true);
	observed = await page.evaluate(async () => {
		const store = (await import('/src/lib/smokeping.svelte.ts')).smokepingStore;
		return { loaded: store.loadedGeneration, summary: store.summary.marker };
	});
	if (history.length !== beforeChurn + 3 || observed.loaded || observed.summary !== previousSummary)
		throw Error('continuous generation churn was not bounded or preserved old summary');
	console.log('generation retry checks passed');
	generation = '2'.repeat(32);
	await refresh();
	const previousTargets = await page.evaluate(
		async () =>
			(await import('/src/lib/smokeping.svelte.ts')).smokepingStore.manifest.targets.length
	);
	manifest.targets.push({ ...manifest.targets[0], id: 'group.new' });
	generation = '4'.repeat(32);
	failHistory = true;
	await refresh(true);
	const retained = await page.evaluate(async () => {
		const store = (await import('/src/lib/smokeping.svelte.ts')).smokepingStore;
		return { count: store.manifest.targets.length, loaded: store.loadedGeneration };
	});
	if (
		retained.count !== previousTargets ||
		retained.loaded === generation ||
		!(await page.getByText('Failed to refresh', { exact: true }).count())
	)
		throw Error('changed topology did not preserve the prior view');
	manifest.targets.pop();
	failHistory = false;
	generation = '2'.repeat(32);
	await refresh();
	failSync = true;
	const beforeFallback = history.length;
	await refresh();
	if (history.length <= beforeFallback) throw Error('lost sync did not reload direct-mode data');
	const fallbackState = await page.evaluate(async () => {
		const store = (await import('/src/lib/smokeping.svelte.ts')).smokepingStore;
		return { syncError: store.syncError, manifest: !!store.manifest, summary: !!store.summary };
	});
	if (!fallbackState.syncError || !fallbackState.manifest || !fallbackState.summary)
		throw Error('lost sync did not retain direct-mode data');
	await page.reload({ waitUntil: 'networkidle' });
	const initialFallback = await page.evaluate(async () => {
		const store = (await import('/src/lib/smokeping.svelte.ts')).smokepingStore;
		return { syncError: store.syncError, manifest: !!store.manifest, summary: !!store.summary };
	});
	if (!initialFallback.syncError || !initialFallback.manifest || !initialFallback.summary)
		throw Error('initial sync failure did not load direct-mode data');

	console.log('direct-mode fallback passed');
	await page.evaluate(async () => {
		const { historyRequest, retryDelay } = await import('/src/lib/history-requests.ts');
		const { HttpError } = await import('/src/lib/http.ts');
		if (
			retryDelay('2', 0, 0) !== 2000 ||
			retryDelay('Thu, 01 Jan 1970 00:00:02 GMT', 0, 0) !== 2000 ||
			retryDelay('invalid', 1, 0) !== 500
		)
			throw Error('Retry-After parsing failed');
		let active = 0,
			maximum = 0,
			attempts = 0;
		await Promise.all(
			Array.from({ length: 12 }, () =>
				historyRequest(async () => {
					active++;
					maximum = Math.max(maximum, active);
					await new Promise((resolve) => setTimeout(resolve, 10));
					active--;
				})
			)
		);
		if (maximum !== 3) throw Error('History concurrency limit failed');
		await historyRequest(async () => {
			if (++attempts === 1) throw new HttpError({ message: 'busy', status: 503, retryAfter: '0' });
		});
		if (attempts !== 2) throw Error('History retry failed');
		attempts = 0;
		try {
			await historyRequest(async () => {
				attempts++;
				throw new HttpError({ message: 'busy', status: 503, retryAfter: '60' });
			});
		} catch {}
		if (attempts !== 1) throw Error('Retry-After exceeded wait bound');
	});

	console.log('history scheduler checks passed');
	await page.evaluate(async () => {
		const { refreshDeadline } = await import('/src/lib/refresh-window.ts');
		const manifest = { step: 300, targets: [{ id: 'x', step: 300 }] };
		const sample = { target: 'x', updatedAt: 100, stale: false, available: true };
		const summary = { generatedAt: 995, samples: [sample] };
		if (refreshDeadline(manifest, summary, 1000000) !== 1001000) throw Error('stale boundary');
		sample.stale = true;
		if (refreshDeadline(manifest, summary, 1000000) !== 1025000) throw Error('cache age boundary');
		summary.generatedAt = 1190;
		if (refreshDeadline(manifest, summary, 1199000) !== 1200000) throw Error('history boundary');
	});

	console.log('refresh window checks passed');
	failSync = false;
	retryMode = true;
	await page.evaluate(async () =>
		(await import('/src/lib/store.svelte.ts')).appStore.getState().setUiTheme('legacy')
	);
	await page.goto(
		(process.env.TEST_BASE_URL || 'http://127.0.0.1:43811') + '/targets/group/target',
		{ waitUntil: 'networkidle' }
	);
	await page.waitForTimeout(2000);
	if (retriedRanges.size < 4) throw Error('legacy stacked view did not retry all chart ranges');
	for (const range of retriedRanges) {
		if (history.filter((query) => new URLSearchParams(query).get('range') === range).length < 2)
			throw Error('503 did not retry ' + range);
	}

	console.log('legacy stacked 503 recovery passed');
	retryMode = false;
	generation = '5'.repeat(32);
	let releaseLegacy;
	const legacyHeld = new Promise((resolve) => (heldHistory = resolve));
	holdHistory = new Promise((resolve) => (releaseLegacy = resolve));
	const legacyRefresh = refresh();
	await legacyHeld;
	const beforeSwitch = history.length;
	await page.evaluate(async () =>
		(await import('/src/lib/store.svelte.ts')).appStore.getState().setPreferredSource('agent')
	);
	await page.waitForTimeout(500);
	releaseLegacy();
	await legacyRefresh;
	await page.waitForTimeout(500);
	const agentRanges = new Set(
		history
			.slice(beforeSwitch)
			.filter((query) => query.includes('sources=agent&'))
			.map((query) => new URLSearchParams(query).get('range'))
	);
	if (agentRanges.size < 4) throw Error('legacy source switch did not replace all chart requests');
	console.log('legacy stacked cancellation passed');
	manifest.presentation.detailRanges = [
		{ range: '3h', title: 'Three' },
		{ range: '10h', title: 'New ten hours' }
	];
	generation = '6'.repeat(32);
	failHistory = true;
	await refresh(true);
	if (await page.getByText('New ten hours (10h)', { exact: true }).count())
		throw Error('legacy candidate published after failure');
	failHistory = false;
	const beforeLegacyRetry = history.length;
	await refresh(true);
	if (
		!history
			.slice(beforeLegacyRetry)
			.some((query) => new URLSearchParams(query).get('range') === '10h')
	)
		throw Error('legacy candidate history was not retried');
	if (!(await page.getByText('New ten hours (10h)', { exact: true }).count()))
		throw Error('legacy candidate did not recover');
	console.log('legacy topology recovery passed');
	await page.evaluate(async () =>
		(await import('/src/lib/store.svelte.ts')).appStore.getState().setUiTheme('modern')
	);
	manifest.presentation.charts = [
		{ id: 'loss', metric: 'loss', limit: 10, unit: 'percent', title: 'Loss' }
	];
	manifest.targets.push({
		...manifest.targets[0],
		id: 'group.new',
		menu: 'new-target',
		title: 'New target'
	});
	ranking = [{ target: 'group.target', source: 'master', value: 1 }];
	generation = '7'.repeat(32);
	await page.goto((process.env.TEST_BASE_URL || 'http://127.0.0.1:43811') + '/charts/loss', {
		waitUntil: 'networkidle'
	});
	await page.waitForTimeout(1000);
	if (!(await page.getByText('target', { exact: true }).count()))
		throw Error('initial ranking missing');
	ranking = [{ target: 'group.new', source: 'agent', value: 2 }];
	generation = '8'.repeat(32);
	failHistory = true;
	await refresh(true);
	if (
		!(await page.getByText('target', { exact: true }).count()) ||
		(await page.getByText('New target', { exact: true }).count())
	)
		throw Error('ranking changed after candidate failure');
	failHistory = false;
	const beforeRankingRetry = history.length;
	await refresh(true);
	if (
		!history
			.slice(beforeRankingRetry)
			.some((query) => new URLSearchParams(query).get('target') === 'group.new')
	)
		throw Error('ranking history was not retried');
	if (!(await page.getByText('New target', { exact: true }).count()))
		throw Error('ranking candidate did not recover');
	console.log('modern ranking topology recovery passed');
	await browser.close();
})().catch((err) => {
	console.error(err);
	process.exit(1);
});
