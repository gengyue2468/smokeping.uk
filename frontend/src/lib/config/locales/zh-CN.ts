import type { MessageKey } from './en.js';

export const zhCN: Record<MessageKey, string> = {
	// Common actions & states
	'common.retry': '重试',
	'common.dismiss': '关闭',
	'common.noEntries': '暂无数据',
	'common.all': '全部',
	'common.allProbes': '全部探针',
	'common.compareAll': '全部对比',
	'common.probesCount': '{count} 个探针',
	'common.target': '目标',
	'common.targets': '目标',
	'common.probe': '探针',
	'common.lossPercent': '{pct}% 丢包',
	'common.failPercent': '{pct}% 失败',
	'common.clearFilter': '清除筛选',
	'common.samples': '{count} 个样本',

	// Tabs
	'tabs.scrollLeft': '向左滚动标签页',
	'tabs.scrollRight': '向右滚动标签页',

	// Toasts
	'toast.languageChanged': '语言：{label}',

	// Layout
	'layout.skipToContent': '跳到主要内容',
	'layout.navigation': '导航',
	'layout.openSidebar': '展开侧边栏',
	'layout.closeSidebar': '收起侧边栏',
	'layout.theme': '主题',
	'layout.themeAuto': '自动',
	'layout.themeLight': '浅色',
	'layout.themeDark': '深色',
	'layout.language': '语言',
	'layout.updatedAt': '更新于',

	// Sidebar
	'sidebar.navHome': '概览',
	'sidebar.navChart': '榜单',
	'sidebar.loadingServers': '正在加载目标',

	// Overview page
	'home.loadingOverview': '正在加载概览',
	'home.filterByProbe': '按探针筛选',
	'home.filterTargets': '筛选目标',
	'home.noTargetsMatch': '没有匹配 "{query}" 的目标。',
	'home.kpiTargets': '监控目标',
	'home.kpiActiveChecks': '在线检测',
	'home.kpiMedianRtt': '中位延迟',
	'home.kpiLossAlerts': '丢包告警',
	'home.overviewMetrics': '概览指标',
	'home.rankings': '排行榜',
	'home.liveLatencyMatrix': '实时延迟矩阵',
	'home.fleetStatus': '探针状态',
	'home.fleetIntro': '{active} / {total} 个检测在线，覆盖 {targets} 个目标',
	'home.healthOk': '正常',
	'home.healthWarn': '有丢包',
	'home.healthError': '严重丢包',
	'home.healthInactive': '过期 / 不可用',
	'home.noProbeConfigured': '未配置探针',
	'home.unavailable': '不可用',
	'home.stale': '数据过期',
	'home.sampleUpdatedAt': '样本更新时间',

	// Charts / Rankings page
	'charts.emptyForFilter': '当前探针筛选下暂无数据。',

	// Target & Chart views
	'chart.loading': '正在加载图表',
	'chart.probeSource': '探针来源',
	'chart.probeFilter': '探针筛选',
	'chart.timeRange': '时间范围',
	'chart.resetZoom': '重置缩放',
	'chart.noData': '当前时间范围暂无数据。',
	'chart.medianRtt': '中位延迟',
	'chart.medianQuery': '中位查询',
	'chart.medianResponse': '中位响应',
	'chart.pingSpread': 'Ping 分布 ({count})',
	'chart.querySpread': '查询分布 ({count})',
	'chart.requestSpread': '请求分布 ({count})',
	'chart.probeSpread': '探测分布 ({count})',
	'chart.packetLoss': '丢包',
	'chart.queryFailure': '查询失败',
	'chart.requestFailure': '请求失败',
	'chart.yScaleLabel': '纵轴模式',
	'chart.yScaleZero': '0 基线',
	'chart.yScaleAuto': '自动',
	'chart.hoverRange': '范围',
	'chart.loadFailed': '加载历史数据失败',

	// Metric labels
	'metric.last': '最新',
	'metric.average': '平均',
	'metric.p95': 'P95',
	'metric.min': '最小',
	'metric.max': '最大',
	'metric.stddev': '标准差',
	'metric.median': '中位数',
	'metric.avgLoss': '平均丢包',
	'metric.avgFail': '平均失败',
	'metric.loss': '丢包',
	'metric.fail': '失败',

	// Target properties
	'target.history': '历史图表',
	'target.liveMetrics': '实时指标',
	'target.propProbe': '探测方式',
	'target.propInterval': '探测间隔',
	'target.propResolution': '采样粒度',
	'target.propSamples': '有效样本',
	'target.propSources': '探针来源',
	'target.propLastSample': '最近采样',
	'target.propRemark': '备注',
	'target.pingsCount': '{count} pings',
	'target.queriesCount': '{count} queries',
	'target.requestsCount': '{count} requests',
	'target.probesCount': '{count} probes',
	'target.resolutionNative': '{step} (原生)',
	'target.resolutionAggregated': '{step} (由 {nativeStep} 聚合)',
	'target.samplesPoints': '{known} / {total} 个采样点 ({range})',
	'target.samplesProbes': '{available} / {total} 个探针 ({range})',

	// Error page
	'error.notFound': '页面未找到',
	'error.notFoundDetail': '页面 {path} 不存在。',
	'error.targetNotFound': '未找到目标',
	'error.generic': '发生错误',
	'error.pathMissingPrefix': '路径',
	'error.unexpected': '发生了意外错误。',
	'error.backHome': '返回概览'
};
