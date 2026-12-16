import type { ThemeBundle } from '../types.js';
import { MODERN_CHART_THEME } from './chart-theme.js';
import ModernShell from './ModernShell.svelte';

export const modernTheme: ThemeBundle = {
	id: 'modern',
	chartTheme: MODERN_CHART_THEME,
	Shell: ModernShell
};
