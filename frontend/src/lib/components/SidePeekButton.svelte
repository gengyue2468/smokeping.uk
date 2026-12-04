<script lang="ts">
	import SidePeekIcon from '#lib/components/SidePeekIcon.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import { sidePeek, t } from '#lib';

	interface Props {
		targetId: string;
		source?: string | null;
		revealOnGroupHover?: boolean;
		class?: string;
	}

	let {
		targetId,
		source = null,
		revealOnGroupHover = true,
		class: className = ''
	}: Props = $props();

	function handleClick(event: MouseEvent) {
		event.preventDefault();
		event.stopPropagation();
		sidePeek.openTarget(targetId, source);
	}
</script>

{#snippet triggerButton(props: Record<string, unknown>)}
	<button
		{...props}
		type="button"
		onclick={handleClick}
		aria-label={t('common.openInSidePeek')}
		class="inline-flex h-5 shrink-0 items-center gap-1 rounded border border-line bg-surface-elevated px-1.5 text-[10px] font-medium tracking-wide whitespace-nowrap text-ink-secondary transition-colors hover:border-line-strong hover:bg-surface-hover hover:text-ink active:scale-[0.97] {className}"
		style="box-shadow: var(--shadow-sm);"
	>
		<SidePeekIcon class="size-3" />
		<span>{t('common.open')}</span>
	</button>
{/snippet}

{#if revealOnGroupHover}
	<span
		class="pointer-events-none absolute top-1/2 right-0 hidden -translate-y-1/2 items-center opacity-0 transition-opacity duration-150 md:inline-flex md:group-hover/row:pointer-events-auto md:group-hover/row:opacity-100 md:focus-within:pointer-events-auto md:focus-within:opacity-100"
	>
		<Tooltip text={t('common.openInSidePeek')} side="top">
			{#snippet trigger({ props })}
				{@render triggerButton(props)}
			{/snippet}
		</Tooltip>
	</span>
{:else}
	<Tooltip text={t('common.openInSidePeek')} side="top">
		{#snippet trigger({ props })}
			{@render triggerButton(props)}
		{/snippet}
	</Tooltip>
{/if}
