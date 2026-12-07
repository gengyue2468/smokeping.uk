export const LEGACY_PREVIEW_LINES = [
	{
		stroke: '#16a34a',
		width: 1.6,
		points: '16,28 48,28 48,22 86,22 86,27 132,27 132,20 174,20 174,25 232,25'
	},
	{
		stroke: '#8b5cf6',
		width: 1.5,
		points: '16,38 60,38 60,34 110,34 110,40 165,40 165,36 232,36'
	},
	{
		stroke: '#2563eb',
		width: 1.5,
		points: '16,54 55,54 55,51 120,51 120,55 180,55 180,52 232,52'
	}
];

export const LEGACY_PREVIEW_LEGEND = [
	{ color: '#16a34a', label: 'Median RTT / Singapore', stats: '37.4 ms av md  0.0 % av ls' },
	{ color: '#2563eb', label: 'Median RTT / Shanghai', stats: '18.2 ms av md  0.0 % av ls' }
];

export const MODERN_PREVIEW_KPIS = [
	{ label: 'Last', value: '36.8 ms' },
	{ label: 'Average', value: '37.4 ms' },
	{ label: 'P95', value: '42.1 ms' },
	{ label: 'Avg Loss', value: '0%' }
];

export const MODERN_PREVIEW_PATHS = [
	{ stroke: '#2383e2', width: 2, opacity: 1, d: 'M0,48 Q30,36 60,42 T120,28 T180,34 T240,30' },
	{ stroke: '#10b981', width: 1.8, opacity: 1, d: 'M0,62 Q35,56 70,58 T140,52 T210,55 T240,53' },
	{ stroke: '#8b5cf6', width: 1.6, opacity: 0.85, d: 'M0,34 Q40,26 80,30 T160,22 T240,26' }
];
