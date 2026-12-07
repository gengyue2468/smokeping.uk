<script lang="ts">
	import type { BrandIconId, NavIconKind } from '#lib';
	import {
		BRAND_ICONS,
		NAV_ICONS,
		UI_ICONS,
		getMetricIcon,
		type SvgIconDef,
		type UiIconName
	} from '#lib/components/icons.js';

	interface Props {
		name?: UiIconName;
		nav?: NavIconKind;
		metric?: string;
		brand?: BrandIconId;
		class?: string;
	}

	let { name, nav, metric, brand, class: className = 'size-3.5' }: Props = $props();

	const def = $derived<SvgIconDef>(
		brand
			? (BRAND_ICONS[brand] ?? BRAND_ICONS.custom)
			: nav
				? (NAV_ICONS[nav] ?? NAV_ICONS.folder)
				: metric !== undefined
					? getMetricIcon(metric)
					: UI_ICONS[name ?? 'expand']
	);
</script>

<svg
	viewBox={def.viewBox}
	fill={def.fill}
	stroke={def.stroke}
	stroke-width={def.strokeWidth}
	stroke-linecap={def.strokeLinecap}
	stroke-linejoin={def.strokeLinejoin}
	class={def.extraClass ? `${className} ${def.extraClass}` : className}
	aria-hidden="true"
>
	{#each def.elements as el, idx (idx)}
		{#if el.tag === 'path'}
			<path
				d={el.d}
				fill={el.fill}
				stroke={el.stroke}
				fill-rule={el.fillRule}
				clip-rule={el.clipRule}
			/>
		{:else if el.tag === 'rect'}
			<rect
				x={el.x}
				y={el.y}
				width={el.width}
				height={el.height}
				rx={el.rx}
				fill={el.fill}
				stroke={el.stroke}
				stroke-width={el.strokeWidth}
				opacity={el.opacity}
			/>
		{:else}
			<circle cx={el.cx} cy={el.cy} r={el.r} fill={el.fill} stroke={el.stroke} />
		{/if}
	{/each}
</svg>
