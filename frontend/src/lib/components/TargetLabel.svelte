<script lang="ts">
	import BrandIcon from './BrandIcon.svelte';
	import flags from './country-flags.json';
	import { parseLabelPrefix } from '#lib/config/index.js';
	import type { BrandIconId } from '#lib/config/index.js';

	interface Props {
		text: string;
		class?: string;
		truncate?: boolean;
	}

	interface ParsedLabel {
		icon: BrandIconId | null;
		flag: number[] | null;
		flagEmoji: string | null;
		text: string;
	}

	const FLAG_RE = /^([\u{1F1E6}-\u{1F1FF}]{2})/u;

	function flagCode(emoji: string): string {
		return Array.from(emoji, (char) =>
			String.fromCharCode(char.codePointAt(0)! - 0x1f1e6 + 97)
		).join('');
	}

	let { text, class: className = '', truncate = true }: Props = $props();

	const parsed = $derived.by<ParsedLabel>(() => {
		let rest = text;
		let icon: BrandIconId | null = null;
		let flag: number[] | null = null;
		let flagEmoji: string | null = null;

		for (let pass = 0; pass < 2; pass++) {
			const match = FLAG_RE.exec(rest);
			if (match) {
				const coords = (flags as Record<string, number[]>)[flagCode(match[1])];
				if (coords) {
					flag = coords;
					flagEmoji = match[1];
					rest = rest.slice(match[1].length).trimStart();
					continue;
				}
			}
			const brand = parseLabelPrefix(rest);
			if (brand.icon) {
				icon = brand.icon;
				rest = brand.text;
				continue;
			}
			break;
		}

		return { icon, flag, flagEmoji, text: rest };
	});
</script>

{#if parsed.icon || parsed.flag}
	<span
		class="target-label {parsed.icon ? 'target-label--brand' : ''} target-label--flag {className}"
		title={truncate ? parsed.text : undefined}
	>
		{#if parsed.flag}
			<span
				class="server-flag"
				role="img"
				aria-label={parsed.flagEmoji ?? undefined}
				style:--flag-x="{parsed.flag[0]}px"
				style:--flag-y="{parsed.flag[1]}px"
				style:--flag-width="{parsed.flag[2]}px"
				style:--flag-height="{parsed.flag[3]}px"
			></span>
		{/if}
		{#if parsed.icon}
			<BrandIcon id={parsed.icon} class="target-label__icon" />
		{/if}
		<span class="target-label__text {truncate ? 'target-label--truncate' : ''}">
			{parsed.text}
		</span>
	</span>
{:else}
	<span
		class="target-label {truncate ? 'target-label--truncate' : ''} {className}"
		title={truncate ? parsed.text : undefined}
	>
		{parsed.text}
	</span>
{/if}
