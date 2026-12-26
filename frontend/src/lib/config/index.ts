export {
	LOCALES,
	MESSAGES,
	detectBrowserLocale,
	type Locale,
	type MessageKey
} from './locales/index.js';
export { siteConfig, compareChartIds } from './site.js';
export {
	resolveChartLabel,
	resolveGroupLabel,
	resolveNavDisplay,
	resolveNavIcon,
	resolveSourceLabel,
	resolveTargetLabel,
	type NavIconKind
} from './sections.js';
export { getProbeTerms } from './probes.js';
export { parseLabelPrefix, stripLabelPrefix, type BrandIconId } from './brands.js';
