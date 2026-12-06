export {
	LOCALES,
	MESSAGES,
	detectBrowserLocale,
	pickLocalized,
	type Locale,
	type LocalizedText,
	type MessageKey
} from './locales/index.js';
export {
	UI_THEMES,
	siteConfig,
	compareChartIds,
	type BannerLink,
	type BannerLinkIcon,
	type SiteBannerConfig,
	type SiteConfig,
	type UiTheme
} from './site.js';
export {
	CHART_LABELS,
	GROUP_LABELS,
	NAV_ICON_MATCHERS,
	SECTION_ADAPTERS,
	SOURCE_LABELS,
	TARGET_LABELS,
	resolveChartLabel,
	resolveGroupLabel,
	resolveNavDisplay,
	resolveNavIcon,
	resolveSourceLabel,
	resolveTargetLabel,
	type NavDisplayInfo,
	type NavIconKind,
	type SectionAdapter
} from './sections.js';
export {
	PROBE_MATCHERS,
	PROBE_TERMS,
	getProbeTerms,
	resolveProbeCategory,
	type ProbeCategory,
	type ProbeTerminology
} from './probes.js';
export {
	BRAND_ICON_IDS,
	parseLabelPrefix,
	stripLabelPrefix,
	type BrandIconId,
	type ParsedLabel
} from './brands.js';
