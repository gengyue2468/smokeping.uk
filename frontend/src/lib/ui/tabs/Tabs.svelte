<script lang="ts" module>
	export type { TabItem } from './tabs-motion.js';
</script>

<script lang="ts">
	import { ChevronLeft, ChevronRight } from 'svelte-radix';
	import { createTabsMotion, type TabItem } from './tabs-motion.js';

	export interface TabsLabels {
		scrollLeft?: string;
		scrollRight?: string;
	}

	interface Props {
		items: TabItem[];
		value: string;
		onChange: (id: string) => void;
		ariaLabel?: string;
		bordered?: boolean;
		compact?: boolean;
		surface?: 'default' | 'elevated';
		labels?: TabsLabels;
	}

	let {
		items,
		value,
		onChange,
		ariaLabel = 'Tabs',
		bordered = true,
		compact = false,
		surface = 'default',
		labels
	}: Props = $props();

	let scrollEl = $state<HTMLDivElement | null>(null);
	let canScrollLeft = $state(false);
	let canScrollRight = $state(false);

	const itemsSignature = $derived(
		items.map((i) => `${i.id}:${i.label}:${i.count ?? ''}`).join('|')
	);

	function updateScrollButtons() {
		const el = scrollEl;
		if (!el) {
			canScrollLeft = false;
			canScrollRight = false;
			return;
		}
		canScrollLeft = el.scrollLeft > 2;
		canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
	}

	function scrollTabs(direction: -1 | 1) {
		const el = scrollEl;
		if (!el) return;
		const step = Math.max(140, Math.round(el.clientWidth * 0.65));
		el.scrollBy({ left: direction * step, behavior: 'smooth' });
	}

	const tabsMotion = createTabsMotion(
		() => scrollEl,
		() => updateScrollButtons()
	);
</script>

<div class="relative isolate max-w-full min-w-0 {bordered ? 'border-b border-line-subtle' : ''}">
	{#if canScrollLeft}
		<div
			class="pointer-events-none absolute top-0 bottom-0 left-0 z-10 flex items-start bg-gradient-to-r pr-3 {surface ===
			'elevated'
				? 'from-surface-elevated via-surface-elevated/90 to-transparent'
				: 'from-surface via-surface/90 to-transparent'}"
		>
			<button
				type="button"
				onclick={() => scrollTabs(-1)}
				aria-label={labels?.scrollLeft ?? 'Scroll tabs left'}
				class="pointer-events-auto flex size-6 items-center justify-center rounded border border-line-subtle text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95 {surface ===
				'elevated'
					? 'bg-surface-elevated'
					: 'bg-surface'}"
			>
				<ChevronLeft class="size-3.5" />
			</button>
		</div>
	{/if}

	<div
		bind:this={scrollEl}
		onscroll={updateScrollButtons}
		class="no-scrollbar max-w-full overflow-x-auto"
	>
		<div
			use:tabsMotion={{
				value,
				signature: itemsSignature
			}}
			role="tablist"
			aria-label={ariaLabel}
			class="relative inline-flex min-w-full items-center gap-1 pb-1.5"
		>
			<div
				data-tab-pill
				aria-hidden="true"
				class="pointer-events-none absolute top-0 left-0 h-6 rounded bg-surface-active"
			></div>
			<div
				data-tab-bar
				aria-hidden="true"
				class="pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-accent"
			></div>

			{#each items as item (item.id)}
				{@const active = value === item.id}
				<button
					data-tab-id={item.id}
					type="button"
					role="tab"
					aria-selected={active}
					onclick={() => onChange(item.id)}
					class="relative z-[1] inline-flex h-6 shrink-0 items-center rounded text-xs whitespace-nowrap transition-colors {compact
						? 'px-2 tabular-nums'
						: 'px-2.5'} {active
						? 'font-medium text-ink'
						: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
				>
					<span>{item.label}</span>
					{#if item.count !== undefined}
						<span class="ml-1.5 font-num text-[11px] text-ink-muted tabular-nums">
							{item.count}
						</span>
					{/if}
				</button>
			{/each}
		</div>
	</div>

	{#if canScrollRight}
		<div
			class="pointer-events-none absolute top-0 right-0 bottom-0 z-10 flex items-start bg-gradient-to-l pl-3 {surface ===
			'elevated'
				? 'from-surface-elevated via-surface-elevated/90 to-transparent'
				: 'from-surface via-surface/90 to-transparent'}"
		>
			<button
				type="button"
				onclick={() => scrollTabs(1)}
				aria-label={labels?.scrollRight ?? 'Scroll tabs right'}
				class="pointer-events-auto flex size-6 items-center justify-center rounded border border-line-subtle text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink active:scale-95 {surface ===
				'elevated'
					? 'bg-surface-elevated'
					: 'bg-surface'}"
			>
				<ChevronRight class="size-3.5" />
			</button>
		</div>
	{/if}
</div>
