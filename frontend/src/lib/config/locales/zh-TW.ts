import type { MessageKey } from './en.js';

export const zhTW: Record<MessageKey, string> = {
	// Common actions & states
	'common.retry': '重試',
	'common.dismiss': '關閉',
	'common.noEntries': '暫無資料',
	'common.all': '全部',
	'common.allProbes': '全部探針',
	'common.compareAll': '全部比較',
	'common.probesCount': '{count} 個探針',
	'common.target': '目標',
	'common.targets': '目標',
	'common.probe': '探針',
	'common.lossPercent': '{pct}% 遺失',
	'common.failPercent': '{pct}% 失敗',
	'common.clearFilter': '清除篩選',
	'common.samples': '{count} 個樣本',

	// Tabs
	'tabs.scrollLeft': '向左捲動分頁',
	'tabs.scrollRight': '向右捲動分頁',

	// Toasts
	'toast.languageChanged': '語言：{label}',

	// Layout
	'layout.skipToContent': '跳至主要內容',
	'layout.navigation': '導覽',
	'layout.openSidebar': '展開側邊欄',
	'layout.closeSidebar': '收合側邊欄',
	'layout.theme': '主題',
	'layout.themeAuto': '自動',
	'layout.themeLight': '淺色',
	'layout.themeDark': '深色',
	'layout.language': '語言',
	'layout.updatedAt': '更新於',

	// Sidebar
	'sidebar.navHome': '總覽',
	'sidebar.navChart': '排行',
	'sidebar.loadingServers': '正在載入目標',

	// Overview page
	'home.loadingOverview': '正在載入總覽',
	'home.filterByProbe': '依探針篩選',
	'home.filterTargets': '篩選目標',
	'home.noTargetsMatch': '沒有符合 "{query}" 的目標。',
	'home.kpiTargets': '監控目標',
	'home.kpiActiveChecks': '線上偵測',
	'home.kpiMedianRtt': '中位延遲',
	'home.kpiLossAlerts': '遺失告警',
	'home.overviewMetrics': '總覽指標',
	'home.rankings': '排行榜',
	'home.liveLatencyMatrix': '即時延遲矩陣',
	'home.fleetStatus': '探針狀態',
	'home.fleetIntro': '{active} / {total} 個偵測線上，涵蓋 {targets} 個目標',
	'home.healthOk': '正常',
	'home.healthWarn': '有遺失',
	'home.healthError': '嚴重遺失',
	'home.healthInactive': '過期 / 無法使用',
	'home.noProbeConfigured': '未設定探針',
	'home.unavailable': '無法使用',
	'home.stale': '資料過期',
	'home.sampleUpdatedAt': '樣本更新時間',

	// Charts / Rankings page
	'charts.emptyForFilter': '目前探針篩選下暫無資料。',

	// Target & Chart views
	'chart.loading': '正在載入圖表',
	'chart.probeSource': '探針來源',
	'chart.probeFilter': '探針篩選',
	'chart.timeRange': '時間範圍',
	'chart.resetZoom': '重設縮放',
	'chart.noData': '目前時間範圍暫無資料。',
	'chart.medianRtt': '中位延遲',
	'chart.medianQuery': '中位查詢',
	'chart.medianResponse': '中位回應',
	'chart.pingSpread': 'Ping 分佈 ({count})',
	'chart.querySpread': '查詢分佈 ({count})',
	'chart.requestSpread': '請求分佈 ({count})',
	'chart.probeSpread': '探測分佈 ({count})',
	'chart.packetLoss': '封包遺失',
	'chart.queryFailure': '查詢失敗',
	'chart.requestFailure': '請求失敗',
	'chart.yScaleLabel': '縱軸模式',
	'chart.yScaleZero': '0 基線',
	'chart.yScaleAuto': '自動',
	'chart.hoverRange': '範圍',
	'chart.loadFailed': '載入歷史資料失敗',

	// Metric labels
	'metric.last': '最新',
	'metric.average': '平均',
	'metric.p95': 'P95',
	'metric.min': '最小',
	'metric.max': '最大',
	'metric.stddev': '標準差',
	'metric.median': '中位數',
	'metric.avgLoss': '平均遺失',
	'metric.avgFail': '平均失敗',
	'metric.loss': '遺失',
	'metric.fail': '失敗',

	// Target properties
	'target.history': '歷史圖表',
	'target.liveMetrics': '即時指標',
	'target.propProbe': '探測方式',
	'target.propInterval': '探測間隔',
	'target.propResolution': '採樣粒度',
	'target.propSamples': '有效樣本',
	'target.propSources': '探針來源',
	'target.propLastSample': '最近採樣',
	'target.propRemark': '備註',
	'target.pingsCount': '{count} pings',
	'target.queriesCount': '{count} queries',
	'target.requestsCount': '{count} requests',
	'target.probesCount': '{count} probes',
	'target.resolutionNative': '{step} (原生)',
	'target.resolutionAggregated': '{step} (由 {nativeStep} 聚合)',
	'target.samplesPoints': '{known} / {total} 個採樣點 ({range})',
	'target.samplesProbes': '{available} / {total} 個探針 ({range})',

	// Error page
	'error.notFound': '找不到頁面',
	'error.notFoundDetail': '頁面 {path} 不存在。',
	'error.targetNotFound': '找不到目標',
	'error.generic': '發生錯誤',
	'error.pathMissingPrefix': '路徑',
	'error.unexpected': '發生了未預期的錯誤。',
	'error.backHome': '返回總覽'
};
