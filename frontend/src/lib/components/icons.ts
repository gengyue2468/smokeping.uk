import type { BrandIconId, NavIconKind } from '../config/index.js';

export type SvgElementDef =
	| {
			tag: 'path';
			d: string;
			fill?: string;
			stroke?: string;
			fillRule?: 'evenodd' | 'nonzero';
			clipRule?: 'evenodd' | 'nonzero';
	  }
	| {
			tag: 'rect';
			x: number;
			y: number;
			width: number;
			height: number;
			rx?: number;
			fill?: string;
			stroke?: string;
			strokeWidth?: number;
			opacity?: number;
	  }
	| {
			tag: 'circle';
			cx: number;
			cy: number;
			r: number;
			fill?: string;
			stroke?: string;
	  };

export interface SvgIconDef {
	viewBox: string;
	fill?: string;
	stroke?: string;
	strokeWidth?: number;
	strokeLinecap?: 'round' | 'butt' | 'square';
	strokeLinejoin?: 'round' | 'miter' | 'bevel';
	extraClass?: string;
	elements: SvgElementDef[];
}

export type UiIconName = 'expand' | 'sidePeek' | 'x' | 'telegram' | 'linkedin' | 'email';

export const UI_ICONS: Record<UiIconName, SvgIconDef> = {
	expand: {
		viewBox: '0 0 15 15',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				d: 'M3.75 7.75C4.02614 7.75 4.25 7.97386 4.25 8.25V10.75H6.75C7.02614 10.75 7.25 10.9739 7.25 11.25C7.25 11.5261 7.02614 11.75 6.75 11.75H3.75C3.47386 11.75 3.25 11.5261 3.25 11.25V8.25C3.25 7.97386 3.47386 7.75 3.75 7.75ZM11.3506 3.25977C11.5786 3.30629 11.75 3.50829 11.75 3.75V6.75C11.75 7.02614 11.5261 7.25 11.25 7.25C10.9739 7.25 10.75 7.02614 10.75 6.75V4.25H8.25C7.97386 4.25 7.75 4.02614 7.75 3.75C7.75 3.47386 7.97386 3.25 8.25 3.25H11.25L11.3506 3.25977Z'
			}
		]
	},
	sidePeek: {
		viewBox: '0 0 16 16',
		fill: 'none',
		extraClass: 'shrink-0',
		elements: [
			{
				tag: 'rect',
				x: 1.75,
				y: 2.75,
				width: 12.5,
				height: 10.5,
				rx: 1.75,
				stroke: 'currentColor',
				strokeWidth: 1.3
			},
			{
				tag: 'rect',
				x: 8.25,
				y: 4.25,
				width: 4.5,
				height: 7.5,
				rx: 0.75,
				fill: 'currentColor',
				opacity: 0.75
			}
		]
	},
	x: {
		viewBox: '0 0 24 24',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				d: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z'
			}
		]
	},
	telegram: {
		viewBox: '0 0 24 24',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				d: 'M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm4.962 7.224c.1-.002.321.023.465.14a.5.5 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635'
			}
		]
	},
	linkedin: {
		viewBox: '0 0 24 24',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				d: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065m1.782 13.019H3.555V9h3.564zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0z'
			}
		]
	},
	email: {
		viewBox: '0 0 24 24',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: 1.8,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		elements: [
			{ tag: 'rect', x: 2, y: 4, width: 20, height: 16, rx: 2 },
			{ tag: 'path', d: 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7' }
		]
	}
};

export const NAV_ICONS: Record<NavIconKind, SvgIconDef> = {
	home: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				d: 'M8 1.6a.75.75 0 0 1 .48.17l5.5 4.55a.75.75 0 0 1 .27.58v6.35c0 .69-.56 1.25-1.25 1.25H10v-4a.75.75 0 0 0-.75-.75h-2.5A.75.75 0 0 0 6 10.5v4H3c-.69 0-1.25-.56-1.25-1.25V6.9c0-.22.1-.44.27-.58l5.5-4.55A.75.75 0 0 1 8 1.6Z'
			}
		]
	},
	chart: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{ tag: 'rect', x: 1.5, y: 9, width: 2.4, height: 5.5, rx: 0.7 },
			{ tag: 'rect', x: 5, y: 5.5, width: 2.4, height: 9, rx: 0.7 },
			{ tag: 'rect', x: 8.5, y: 7.25, width: 2.4, height: 7.25, rx: 0.7 },
			{ tag: 'rect', x: 12, y: 2.25, width: 2.4, height: 12.25, rx: 0.7 }
		]
	},
	server: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				fillRule: 'evenodd',
				clipRule: 'evenodd',
				d: 'M2.75 2h10.5c.69 0 1.25.56 1.25 1.25v2.5c0 .69-.56 1.25-1.25 1.25H2.75C2.06 7 1.5 6.44 1.5 5.75v-2.5C1.5 2.56 2.06 2 2.75 2Zm1.5 3.35a.85.85 0 1 0 0-1.7.85.85 0 0 0 0 1.7Zm5.25-1.45a.6.6 0 0 0 0 1.2h2.25a.6.6 0 0 0 0-1.2H9.5Z'
			},
			{
				tag: 'path',
				fillRule: 'evenodd',
				clipRule: 'evenodd',
				d: 'M2.75 9h10.5c.69 0 1.25.56 1.25 1.25v2.5c0 .69-.56 1.25-1.25 1.25H2.75c-.69 0-1.25-.56-1.25-1.25v-2.5C1.5 9.56 2.06 9 2.75 9Zm1.5 3.35a.85.85 0 1 0 0-1.7.85.85 0 0 0 0 1.7Zm5.25-1.45a.6.6 0 0 0 0 1.2h2.25a.6.6 0 0 0 0-1.2H9.5Z'
			}
		]
	},
	network: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				fillRule: 'evenodd',
				clipRule: 'evenodd',
				d: 'M8 1.5a2.25 2.25 0 0 1 .75 4.37v1.38h3.5A1.75 1.75 0 0 1 14 9v1.13a2.25 2.25 0 1 1-1.5 0V9a.25.25 0 0 0-.25-.25H8.75v1.38a2.25 2.25 0 1 1-1.5 0V8.75h-3.5A.25.25 0 0 0 3.5 9v1.13a2.25 2.25 0 1 1-1.5 0V9c0-.97.78-1.75 1.75-1.75h3.5V5.87A2.25 2.25 0 0 1 8 1.5Z'
			}
		]
	},
	globe: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				d: 'M6.3 1.72C6.84 1.58 7.41 1.5 8 1.5s1.16.08 1.7.22c.46 1.26.75 3.25.8 5.73H5.5c.05-2.48.34-4.47.8-5.73Z'
			},
			{
				tag: 'path',
				d: 'M5.5 8.55h5c-.05 2.48-.34 4.47-.8 5.73-.54.14-1.11.22-1.7.22s-1.16-.08-1.7-.22c-.46-1.26-.75-3.25-.8-5.73Z'
			},
			{ tag: 'path', d: 'M4.35 7.45H1.54A6.5 6.5 0 0 1 5.08 2.2c-.45 1.38-.67 3.18-.73 5.25Z' },
			{ tag: 'path', d: 'M11.65 7.45c-.06-2.07-.28-3.87-.73-5.25a6.5 6.5 0 0 1 3.54 5.25h-2.81Z' },
			{ tag: 'path', d: 'M1.54 8.55h2.81c.06 2.07.28 3.87.73 5.25a6.5 6.5 0 0 1-3.54-5.25Z' },
			{ tag: 'path', d: 'M11.65 8.55h2.81a6.5 6.5 0 0 1-3.54 5.25c.45-1.38.67-3.18.73-5.25Z' }
		]
	},
	layers: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				d: 'M7.65 1.66a.75.75 0 0 1 .7 0l6 3.15a.65.65 0 0 1 0 1.15l-6 3.15a.75.75 0 0 1-.7 0l-6-3.15a.65.65 0 0 1 0-1.15l6-3.15Z'
			},
			{
				tag: 'path',
				d: 'M2.15 7.98 7.65 10.87a.75.75 0 0 0 .7 0l5.5-2.89a.6.6 0 0 1 .56 1.06l-6.06 3.18a.75.75 0 0 1-.7 0L1.59 9.04a.6.6 0 0 1 .56-1.06Z'
			},
			{
				tag: 'path',
				d: 'M2.15 10.88 7.65 13.77a.75.75 0 0 0 .7 0l5.5-2.89a.6.6 0 0 1 .56 1.06l-6.06 3.18a.75.75 0 0 1-.7 0l-6.06-3.18a.6.6 0 0 1 .56-1.06Z'
			}
		]
	},
	cloud: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				d: 'M4.75 13.25h7a3.25 3.25 0 0 0 .48-6.46A4.5 4.5 0 0 0 3.55 6.2a3.25 3.25 0 0 0 1.2 7.05Z'
			}
		]
	},
	folder: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				d: 'M1.5 3.75C1.5 2.78 2.28 2 3.25 2h2.76c.46 0 .9.18 1.23.51l.82.82c.14.14.33.22.53.22h4.16c.97 0 1.75.78 1.75 1.75v6.95c0 .97-.78 1.75-1.75 1.75H3.25c-.97 0-1.75-.78-1.75-1.75V3.75Z'
			}
		]
	}
};

export function getMetricIcon(chartId: string): SvgIconDef {
	if (chartId === 'loss') {
		return {
			viewBox: '0 0 16 16',
			fill: 'none',
			stroke: 'currentColor',
			strokeWidth: 1.5,
			strokeLinecap: 'round',
			strokeLinejoin: 'round',
			extraClass: 'shrink-0 text-ink-muted',
			elements: [
				{
					tag: 'path',
					d: 'M7.14 2.58a1 1 0 0 1 1.72 0l5.42 9.4A1 1 0 0 1 13.42 13.5H2.58a1 1 0 0 1-.86-1.52z'
				},
				{ tag: 'path', d: 'M8 6.25v3' },
				{ tag: 'circle', cx: 8, cy: 11.25, r: 0.6, fill: 'currentColor', stroke: 'none' }
			]
		};
	}
	if (chartId === 'max') {
		return {
			viewBox: '0 0 16 16',
			fill: 'none',
			stroke: 'currentColor',
			strokeWidth: 1.5,
			strokeLinecap: 'round',
			strokeLinejoin: 'round',
			extraClass: 'shrink-0 text-ink-muted',
			elements: [
				{ tag: 'path', d: 'M2 12.5h12' },
				{ tag: 'path', d: 'M3 10.5 6.5 7l2.5 2L13 3.5' },
				{ tag: 'path', d: 'M10.25 3.5H13v2.75' }
			]
		};
	}
	if (chartId === 'median') {
		return {
			viewBox: '0 0 16 16',
			fill: 'none',
			stroke: 'currentColor',
			strokeWidth: 1.5,
			strokeLinecap: 'round',
			strokeLinejoin: 'round',
			extraClass: 'shrink-0 text-ink-muted',
			elements: [
				{ tag: 'circle', cx: 8, cy: 8.5, r: 5.5 },
				{ tag: 'path', d: 'M8 5.5v3l2 1.25' },
				{ tag: 'path', d: 'M6.25 1.75h3.5' }
			]
		};
	}
	return {
		viewBox: '0 0 16 16',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: 1.5,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		extraClass: 'shrink-0 text-ink-muted',
		elements: [{ tag: 'path', d: 'M1.5 8h2.25L5.5 3.5l2.5 9L10.25 5l1.5 3h2.75' }]
	};
}

export const BRAND_ICONS: Record<BrandIconId, SvgIconDef> = {
	cloudflare: {
		viewBox: '0 0 24 24',
		elements: [
			{
				tag: 'path',
				fill: '#F38020',
				d: 'M16.509 16.55c.148-.514.093-.986-.157-1.335-.231-.325-.619-.513-1.093-.535l-8.921-.114a.18.18 0 0 1-.148-.075.184.184 0 0 1-.024-.163.24.24 0 0 1 .206-.162l9.003-.115c1.069-.049 2.226-.914 2.631-1.972l.513-1.341a.36.36 0 0 0 .019-.189C17.959 7.926 15.639 6 12.862 6c-2.56 0-4.737 1.651-5.519 3.944a2.6 2.6 0 0 0-1.825-.508c-1.224.122-2.207 1.106-2.329 2.33a2.6 2.6 0 0 0 .069.927C1.44 12.747 0 14.236 0 16.066c0 .164.012.326.035.485a.166.166 0 0 0 .164.142h16.046a.21.21 0 0 0 .203-.143z'
			},
			{
				tag: 'path',
				fill: '#FAAE40',
				d: 'M19.247 10.903c-.082 0-.163.002-.244.006a.16.16 0 0 0-.148.117l-.35 1.212c-.148.514-.093.986.157 1.336.231.325.619.512 1.093.535l1.906.114c.056.003.108.031.142.075a.184.184 0 0 1 .024.163.24.24 0 0 1-.205.162l-1.981.115c-1.074.05-2.231.914-2.636 1.972l-.143.374a.114.114 0 0 0 .106.155h6.817a.19.19 0 0 0 .184-.137A4.9 4.9 0 0 0 24 15.656c0-2.625-2.128-4.753-4.753-4.753'
			}
		]
	},
	google: {
		viewBox: '0 0 24 24',
		elements: [
			{
				tag: 'path',
				fill: '#4285F4',
				d: 'M23.49 12.275c0-.85-.075-1.668-.215-2.455H12v4.64h6.44c-.277 1.495-1.12 2.762-2.387 3.61v2.998h3.864c2.26-2.08 3.573-5.145 3.573-8.793'
			},
			{
				tag: 'path',
				fill: '#34A853',
				d: 'M12 24c3.24 0 5.956-1.074 7.942-2.907l-3.864-2.998c-1.074.72-2.448 1.145-4.078 1.145-3.136 0-5.79-2.118-6.738-4.963H1.27v3.095C3.244 21.292 7.305 24 12 24'
			},
			{
				tag: 'path',
				fill: '#FBBC05',
				d: 'M5.262 14.277A7.2 7.2 0 0 1 4.885 12c0-.79.136-1.56.377-2.277V6.628H1.27A11.98 11.98 0 0 0 0 12c0 1.936.464 3.768 1.27 5.372z'
			},
			{
				tag: 'path',
				fill: '#EA4335',
				d: 'M12 4.76c1.762 0 3.344.606 4.588 1.795l3.442-3.442C17.95 1.19 15.235 0 12 0 7.305 0 3.244 2.708 1.27 6.628l3.992 3.095C6.21 6.878 8.864 4.76 12 4.76'
			}
		]
	},
	alibaba: {
		viewBox: '0 0 24 24',
		elements: [
			{
				tag: 'path',
				fill: '#FF6A00',
				d: 'M4.615 6A3.615 3.615 0 0 0 1 9.615v4.77A3.615 3.615 0 0 0 4.615 18h2.616l-1.077-2.154H4.615a1.46 1.46 0 0 1-1.461-1.461v-4.77a1.46 1.46 0 0 1 1.461-1.461h1.539L7.231 6zm14.77 0h-2.616l1.077 2.154h1.539a1.46 1.46 0 0 1 1.461 1.461v4.77a1.46 1.46 0 0 1-1.461 1.461h-1.539L16.769 18h2.616A3.615 3.615 0 0 0 23 14.385v-4.77A3.615 3.615 0 0 0 19.385 6M8.769 10.923v2.154h6.462v-2.154z'
			}
		]
	},
	tencent: {
		viewBox: '0 0 24 24',
		elements: [
			{
				tag: 'path',
				fill: '#00A4FF',
				d: 'M18.4 10.1a5.8 5.8 0 0 0-11.2-1.4A4.6 4.6 0 0 0 2 13.2a4.6 4.6 0 0 0 4.6 4.6h11.3a3.9 3.9 0 0 0 .5-7.7m-.5 5.6H6.6a2.5 2.5 0 0 1-.2-5l1.4-.1.4-1.3a3.7 3.7 0 0 1 7.2.7l.2 1.3 1.3.2a1.8 1.8 0 0 1 1 3.4z'
			}
		]
	},
	bunny: {
		viewBox: '0 0 24 24',
		elements: [
			{
				tag: 'path',
				fill: '#FF6600',
				d: 'M17.6 3.2c-.9-.4-2.2.4-3.3 2.1-.6.9-1.1 1.9-1.5 2.8-.6-.1-1.3-.1-1.9.1-.8-1.5-2-3.4-3.3-3.6-1-.1-1.5.9-1.2 2.4.2 1.1.9 2.4 1.7 3.5-1.6 1.2-2.6 3-2.6 5.1 0 3.1 2.7 5.2 6.5 5.2 4.1 0 7-2.4 7-5.9 0-2-.9-3.6-2.3-4.6.9-1.6 1.9-4.1 1.8-5.6-.1-.8-.4-1.3-.9-1.5m-7.1 10.7a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2m4.5 0a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2'
			}
		]
	},
	telecom: {
		viewBox: '0 0 48 48',
		fill: 'none',
		stroke: '#1E7AE0',
		strokeWidth: 3.6,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		elements: [
			{
				tag: 'path',
				d: 'M32.594 30.945c-.699 3.721-1.858 7.623-4.587 10.379c-1.448 1.698-3.58.263-4.378-1.309c-3.203-5.033-4.204-11.177-4.078-17.064c.238-5.273 1.327-10.719 4.28-15.176c1.004-2.257 3.892-1.907 5.083-.033c.618.721 1.11 1.542 1.534 2.389'
			},
			{
				tag: 'path',
				d: 'M16.729 8.329c-3.866 1.52-7.923 3.434-10.38 6.93c-1.334 1.724-1.104 4.41.746 5.669c3.317 2.357 7.647 2.446 11.563 2.332c6.782-.441 13.615-2.267 19.33-6.03c2.132-1.538 4.634-3.626 4.507-6.519c-.364-2.705-3.307-3.9-5.639-4.46a20 20 0 0 0-1.803-.34'
			}
		]
	},
	unicom: {
		viewBox: '0 0 48 48',
		fill: 'none',
		stroke: '#E60012',
		strokeWidth: 3.6,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		elements: [
			{
				tag: 'path',
				d: 'm16.192 27.054l-5.112-5.305c-3.137-3.255-6.728-.153-6.576 2.83a3.794 3.794 0 0 0 6.673 2.185l5.015-5.304m5.2-5.654l5.015-4.919c3.597-3.528 9.406 1.23 5.208 5.401L16.377 31.43c-4.406 4.378 1.925 8.877 5.4 5.401l4.534-4.533'
			},
			{
				tag: 'path',
				d: 'm26.31 15.902l-4.918-5.208c-3.344-3.54-9.08 1.388-5.401 5.112l15.527 15.722c4.21 4.26-1.84 9.372-5.497 5.786l-5.015-4.918m10.802-11.093l5.112 5.305c3.137 3.255 6.728.153 6.576-2.83a3.794 3.794 0 0 0-6.673-2.185l-5.015 5.304'
			}
		]
	},
	mobile: {
		viewBox: '0 0 48 48',
		fill: 'none',
		strokeWidth: 3.6,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		elements: [
			{ tag: 'path', stroke: '#0085D0', d: 'M6 15.5S18 3 24 3s16 11 21 17' },
			{ tag: 'path', stroke: '#0085D0', d: 'M12 21s10-11 15-11s18 15 18 15' },
			{ tag: 'path', stroke: '#8FC31F', d: 'M4 18s10 12 13 12s11-12 14-12s13 12 13 12' },
			{ tag: 'path', stroke: '#0085D0', d: 'M36 27S26 38 21 38S3 23 3 23' },
			{ tag: 'path', stroke: '#0085D0', d: 'M42 32.5S30 45 24 45S8 34 3 28' }
		]
	},
	cernet: {
		viewBox: '0 0 48 48',
		fill: 'none',
		stroke: '#DE4339',
		strokeWidth: 3.2,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		elements: [
			{ tag: 'path', d: 'M4 24a20 12 0 1 0 40 0a20 12 0 1 0-40 0' },
			{ tag: 'path', d: 'M13.5 24a10.5 12 0 1 0 21 0a10.5 12 0 1 0-21 0' },
			{ tag: 'path', d: 'M24 12v24' },
			{ tag: 'path', d: 'M8 17q16 4.5 32 0' },
			{ tag: 'path', d: 'M8 31q16-4.5 32 0' },
			{ tag: 'path', d: 'M18 5.5v7M24 5.5v6.5M30 5.5v7' },
			{ tag: 'path', d: 'M18 35.5v7M24 36v6.5M30 35.5v7' }
		]
	},
	custom: {
		viewBox: '0 0 24 24',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: 2,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		extraClass: 'text-accent',
		elements: [
			{ tag: 'circle', cx: 12, cy: 12, r: 9 },
			{ tag: 'path', d: 'M3.6 9h16.8M3.6 15h16.8' },
			{ tag: 'path', d: 'M12 3a13 13 0 0 0 0 18 13 13 0 0 0 0-18' }
		]
	}
};
