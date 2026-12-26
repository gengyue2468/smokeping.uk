<script lang="ts">
	import { CANONICAL_ICON_INNER } from './canonical-icons.js';

	interface Props {
		name: string;
		class?: string;
		size?: number | string;
		label?: string;
	}

	let { name, class: className = '', size, label }: Props = $props();

	const uid = $props.id();

	const inner = $derived.by(() => {
		const raw = CANONICAL_ICON_INNER[name] ?? '';
		if (!raw) return '';
		const ids = new Set<string>();
		for (const match of raw.matchAll(/\bid=(?:"([^"]+)"|'([^']+)')/g)) {
			const id = match[1] ?? match[2];
			if (id) ids.add(id);
		}
		if (ids.size === 0) return raw;
		let scoped = raw;
		for (const id of ids) {
			const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			scoped = scoped
				.replace(new RegExp(`\\bid=(?:"${escaped}"|'${escaped}')`, 'g'), `id="${id}-${uid}"`)
				.replace(new RegExp(`url\\(#${escaped}\\)`, 'g'), `url(#${id}-${uid})`);
		}
		return scoped;
	});
</script>

<svg
	viewBox="0 0 16 16"
	class="canonical-icon {className}"
	width={size ?? 16}
	height={size ?? 16}
	aria-hidden={label ? undefined : 'true'}
	role={label ? 'img' : undefined}
	aria-label={label}
	fill="none"
	xmlns="http://www.w3.org/2000/svg"
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- icon markup comes from the static local icon table -->
	{@html inner}
</svg>

<style>
	.canonical-icon {
		display: inline-block;
		flex-shrink: 0;
		vertical-align: middle;
	}
</style>
