import type { ThemeBundle } from '../types.js';
import { LEGACY_CHART_THEME } from './chart-theme.js';
import LegacyShell from './LegacyShell.svelte';

export const legacyTheme: ThemeBundle = {
	id: 'legacy',
	chartTheme: LEGACY_CHART_THEME,
	Shell: LegacyShell
};
