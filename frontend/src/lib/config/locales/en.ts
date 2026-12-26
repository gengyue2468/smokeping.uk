export const en = {
	// Common actions & states
	'common.retry': 'Retry',
	'common.dismiss': 'Dismiss',
	'common.noEntries': 'No entries',
	'common.all': 'All',
	'common.allProbes': 'All Probes',
	'common.compareAll': 'Compare All',
	'common.probesCount': '{count} probes',
	'common.target': 'Target',
	'common.targets': 'Targets',
	'common.probe': 'Probe',
	'common.lossPercent': '{pct}% loss',
	'common.failPercent': '{pct}% fail',
	'common.clearFilter': 'Clear filter',
	'common.samples': '{count} samples',

	// Tabs
	'tabs.scrollLeft': 'Scroll tabs left',
	'tabs.scrollRight': 'Scroll tabs right',

	// Toasts
	'toast.languageChanged': 'Language: {label}',

	// Layout
	'layout.skipToContent': 'Skip to main content',
	'layout.navigation': 'Navigation',
	'layout.openSidebar': 'Open sidebar',
	'layout.closeSidebar': 'Close sidebar',
	'layout.theme': 'Theme',
	'layout.themeAuto': 'Auto',
	'layout.themeLight': 'Light',
	'layout.themeDark': 'Dark',
	'layout.language': 'Language',
	'layout.updatedAt': 'Updated at',

	// Sidebar
	'sidebar.navHome': 'Overview',
	'sidebar.navChart': 'Chart',
	'sidebar.loadingServers': 'Loading targets',

	// Overview page
	'home.loadingOverview': 'Loading overview',
	'home.filterByProbe': 'Filter by probe',
	'home.filterTargets': 'Filter targets',
	'home.noTargetsMatch': 'No targets match "{query}".',
	'home.kpiTargets': 'Targets',
	'home.kpiActiveChecks': 'Active Checks',
	'home.kpiMedianRtt': 'Median RTT',
	'home.kpiLossAlerts': 'Loss Alerts',
	'home.overviewMetrics': 'Overview metrics',
	'home.rankings': 'Rankings',
	'home.liveLatencyMatrix': 'Live Latency Matrix',
	'home.fleetStatus': 'Probe health',
	'home.fleetIntro': '{active} of {total} checks active across {targets} targets',
	'home.healthOk': 'Healthy',
	'home.healthWarn': 'Loss',
	'home.healthError': 'Severe loss',
	'home.healthInactive': 'Stale / unavailable',
	'home.noProbeConfigured': 'No probe configured',
	'home.unavailable': 'Unavailable',
	'home.stale': 'stale',
	'home.sampleUpdatedAt': 'Sample updated',

	// Charts / Rankings page
	'charts.emptyForFilter': 'No entries for this probe filter.',

	// Target & Chart views
	'chart.loading': 'Loading chart',
	'chart.probeSource': 'Probe source',
	'chart.probeFilter': 'Probe filter',
	'chart.timeRange': 'Time range',
	'chart.resetZoom': 'Reset zoom',
	'chart.noData': 'No data available for this range.',
	'chart.medianRtt': 'Median RTT',
	'chart.medianQuery': 'Median Query',
	'chart.medianResponse': 'Median Response',
	'chart.pingSpread': 'Ping spread ({count})',
	'chart.querySpread': 'Query spread ({count})',
	'chart.requestSpread': 'Request spread ({count})',
	'chart.probeSpread': 'Probe spread ({count})',
	'chart.packetLoss': 'Packet loss',
	'chart.queryFailure': 'Query failure',
	'chart.requestFailure': 'Request failure',
	'chart.yScaleLabel': 'Y-axis scale',
	'chart.yScaleZero': '0-base',
	'chart.yScaleAuto': 'Auto',
	'chart.hoverRange': 'Range',
	'chart.loadFailed': 'Failed to load history',

	// Metric labels
	'metric.last': 'Last',
	'metric.average': 'Average',
	'metric.p95': 'P95',
	'metric.min': 'Min',
	'metric.max': 'Max',
	'metric.stddev': 'Std Dev',
	'metric.median': 'Median',
	'metric.avgLoss': 'Avg Loss',
	'metric.avgFail': 'Avg Fail',
	'metric.loss': 'Loss',
	'metric.fail': 'Fail',

	// Target properties
	'target.history': 'History',
	'target.liveMetrics': 'Live metrics',
	'target.propProbe': 'Probe',
	'target.propInterval': 'Interval',
	'target.propResolution': 'Resolution',
	'target.propSamples': 'Samples',
	'target.propSources': 'Sources',
	'target.propLastSample': 'Last sample',
	'target.propRemark': 'Remark',
	'target.pingsCount': '{count} pings',
	'target.queriesCount': '{count} queries',
	'target.requestsCount': '{count} requests',
	'target.probesCount': '{count} probes',
	'target.resolutionNative': '{step} (native)',
	'target.resolutionAggregated': '{step} (from {nativeStep})',
	'target.samplesPoints': '{known} / {total} points ({range})',
	'target.samplesProbes': '{available} / {total} probes ({range})',

	// Error page
	'error.notFound': 'Page not found',
	'error.notFoundDetail': 'The page {path} could not be found.',
	'error.targetNotFound': 'Target not found',
	'error.generic': 'Something went wrong',
	'error.pathMissingPrefix': 'The path',
	'error.unexpected': 'An unexpected error occurred.',
	'error.backHome': 'Back to Overview'
} as const;

export type MessageKey = keyof typeof en;
