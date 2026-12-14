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

export type NavIconKind =
	| 'home'
	| 'book'
	| 'components'
	| 'layout'
	| 'code'
	| 'server'
	| 'chart'
	| 'network'
	| 'globe'
	| 'layers'
	| 'folder';
export type MetricIconKind = 'cpu' | 'memory' | 'disk' | 'network';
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
	book: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{
				tag: 'path',
				d: 'M2.25 2.5A1.25 1.25 0 0 1 3.5 1.25h2.75A2.25 2.25 0 0 1 8.5 3.5v10.25a.5.5 0 0 1-.82.38A2.25 2.25 0 0 0 6.25 13.5H3.5a1.25 1.25 0 0 1-1.25-1.25V2.5Zm11.5 0A1.25 1.25 0 0 0 12.5 1.25H9.75A2.25 2.25 0 0 0 7.5 3.5v10.25a.5.5 0 0 0 .82.38 2.25 2.25 0 0 1 1.43-.63h2.75a1.25 1.25 0 0 0 1.25-1.25V2.5Z'
			}
		]
	},
	components: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{ tag: 'rect', x: 2, y: 2, width: 5.25, height: 5.25, rx: 1.25 },
			{ tag: 'rect', x: 8.75, y: 2, width: 5.25, height: 5.25, rx: 1.25 },
			{ tag: 'rect', x: 2, y: 8.75, width: 5.25, height: 5.25, rx: 1.25 },
			{ tag: 'rect', x: 8.75, y: 8.75, width: 5.25, height: 5.25, rx: 1.25 }
		]
	},
	layout: {
		viewBox: '0 0 16 16',
		fill: 'currentColor',
		elements: [
			{ tag: 'rect', x: 1.75, y: 2, width: 4, height: 12, rx: 1.1 },
			{ tag: 'rect', x: 7, y: 2, width: 7.25, height: 3.5, rx: 1.1 },
			{ tag: 'rect', x: 7, y: 6.75, width: 7.25, height: 7.25, rx: 1.1 }
		]
	},
	code: {
		viewBox: '0 0 16 16',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: 1.7,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		elements: [
			{ tag: 'path', d: 'M5.25 4.75 2 8l3.25 3.25' },
			{ tag: 'path', d: 'M10.75 4.75 14 8l-3.25 3.25' },
			{ tag: 'path', d: 'M9.1 3.25 6.9 12.75' }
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
			{
				tag: 'path',
				d: 'M4.35 7.45H1.54A6.5 6.5 0 0 1 5.08 2.2c-.45 1.38-.67 3.18-.73 5.25Z'
			},
			{
				tag: 'path',
				d: 'M11.65 7.45c-.06-2.07-.28-3.87-.73-5.25a6.5 6.5 0 0 1 3.54 5.25h-2.81Z'
			},
			{
				tag: 'path',
				d: 'M1.54 8.55h2.81c.06 2.07.28 3.87.73 5.25a6.5 6.5 0 0 1-3.54-5.25Z'
			},
			{
				tag: 'path',
				d: 'M11.65 8.55h2.81a6.5 6.5 0 0 1-3.54 5.25c.45-1.38.67-3.18.73-5.25Z'
			}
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

export const METRIC_ICONS: Record<MetricIconKind, SvgIconDef> = {
	cpu: {
		viewBox: '0 0 16 16',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: 1.4,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		extraClass: 'shrink-0 text-ink-muted',
		elements: [
			{ tag: 'rect', x: 4, y: 4, width: 8, height: 8, rx: 1.25 },
			{ tag: 'rect', x: 6.25, y: 6.25, width: 3.5, height: 3.5, rx: 0.5 },
			{ tag: 'path', d: 'M6 1.75V4M10 1.75V4M6 12v2.25M10 12v2.25' },
			{ tag: 'path', d: 'M1.75 6H4M1.75 10H4M12 6h2.25M12 10h2.25' }
		]
	},
	memory: {
		viewBox: '0 0 16 16',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: 1.4,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		extraClass: 'shrink-0 text-ink-muted',
		elements: [
			{ tag: 'rect', x: 1.75, y: 4, width: 12.5, height: 6.5, rx: 1.25 },
			{ tag: 'path', d: 'M4.5 6.25v2M7 6.25v2M9.5 6.25v2M11.5 6.25v2' },
			{ tag: 'path', d: 'M4 10.5v2M6.75 10.5v2M9.25 10.5v2M12 10.5v2' }
		]
	},
	disk: {
		viewBox: '0 0 16 16',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: 1.4,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		extraClass: 'shrink-0 text-ink-muted',
		elements: [
			{ tag: 'rect', x: 2.25, y: 2.5, width: 11.5, height: 11, rx: 1.5 },
			{ tag: 'path', d: 'M2.25 9.5h11.5' },
			{ tag: 'circle', cx: 11.25, cy: 11.5, r: 0.65, fill: 'currentColor', stroke: 'none' },
			{ tag: 'path', d: 'M4.75 11.5h2.5' }
		]
	},
	network: {
		viewBox: '0 0 16 16',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: 1.4,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		extraClass: 'shrink-0 text-ink-muted',
		elements: [
			{ tag: 'path', d: 'M5.25 13V3.25M3 5.5 5.25 3.25 7.5 5.5' },
			{ tag: 'path', d: 'M10.75 3v9.75M8.5 10.5l2.25 2.25L13 10.5' }
		]
	}
};
