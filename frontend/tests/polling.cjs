const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async () => {
	const browser = await chromium.launch({
		executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
		args: ['--no-sandbox']
	});
	const page = await browser.newPage();
	let generation = 'a'.repeat(32),
		history = [];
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
		if (u.pathname.endsWith('/sync')) data = { version: 1, completedAt: 123, generation };
		else if (u.pathname.endsWith('/targets')) data = manifest;
		else if (u.pathname.endsWith('/summary'))
			data = { version: 1, generatedAt: 123, samples: [], charts: {} };
		else {
			history.push(u.search);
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
		await route.fulfill({ json: data });
	});
	page.on('pageerror', (err) => console.log('pageerror', err.message));
	await page.goto('http://127.0.0.1:43811/targets/group/target', { waitUntil: 'networkidle' });
	await page.waitForTimeout(3000);
	if (history.length !== 1) throw Error('initial history count: ' + history.length);
	console.log('initial', history);
	const refresh = () =>
		page.evaluate(async () => {
			const m = await import('/src/lib/smokeping.svelte.ts');
			m.smokepingStore.refreshAll(false);
		});
	await refresh();
	await page.waitForTimeout(1000);
	if (history.length !== 1) throw Error('same generation refetched history');
	console.log('same', history);
	generation = 'b'.repeat(32);
	await refresh();
	await page.waitForTimeout(1000);
	if (history.length !== 2) throw Error('new generation history count: ' + history.length);
	console.log('new', history);
	await page.evaluate(async () => {
		let m = await import('/src/lib/store.svelte.ts');
		m.appStore.getState().setPreferredSource('agent');
	});
	await page.waitForTimeout(1000);
	if (!history.at(-1).includes('sources=agent&'))
		throw Error('source change did not refresh history');
	console.log('source', history);
	await browser.close();
})().catch((err) => {
	console.error(err);
	process.exit(1);
});
