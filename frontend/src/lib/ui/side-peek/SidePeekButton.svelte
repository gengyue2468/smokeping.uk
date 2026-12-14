<script lang="ts">
	import Icon from '../icon/Icon.svelte';
	import Tooltip from '../tooltip/Tooltip.svelte';

	interface Props {
		onclick: (event: MouseEvent) => void;
		reveal?: boolean;
		label?: string;
		tooltip?: string;
		class?: string;
	}

	let {
		onclick,
		reveal = true,
		label = 'Open',
		tooltip = 'Open in side peek',
		class: className = ''
	}: Props = $props();

	function handleClick(event: MouseEvent) {
		event.preventDefault();
		event.stopPropagation();
		onclick(event);
	}
</script>

{#snippet triggerButton(props: Record<string, unknown>)}
	<button
		{...props}
		type="button"
		onclick={handleClick}
		aria-label={tooltip}
		class="inline-flex h-5 shrink-0 items-center gap-1 rounded border border-line bg-surface-elevated px-1.5 text-[10px] font-medium tracking-wide whitespace-nowrap text-ink-secondary transition-colors hover:border-line-strong hover:bg-surface-hover hover:text-ink active:scale-[0.97] {className}"
		style="box-shadow: var(--shadow-sm);"
	>
		<Icon name="sidePeek" class="size-3" />
		<span>{label}</span>
	</button>
{/snippet}

{#if reveal}
	<span
		class="pointer-events-none absolute top-1/2 right-0 hidden -translate-y-1/2 items-center opacity-0 transition-opacity duration-150 md:inline-flex md:group-hover/row:pointer-events-auto md:group-hover/row:opacity-100 md:focus-within:pointer-events-auto md:focus-within:opacity-100"
	>
		<Tooltip text={tooltip} side="top">
			{#snippet trigger({ props }: { props: Record<string, unknown> })}
				{@render triggerButton(props)}
			{/snippet}
		</Tooltip>
	</span>
{:else}
	<Tooltip text={tooltip} side="top">
		{#snippet trigger({ props }: { props: Record<string, unknown> })}
			{@render triggerButton(props)}
		{/snippet}
	</Tooltip>
{/if}
