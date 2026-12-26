<script lang="ts">
	import CanonicalIcon from '../icon/CanonicalIcon.svelte';
	import type { TabItem, TabsLabels } from './tabs.js';
	import { t } from '#lib/stores/i18n.svelte.js';

	interface Props {
		items: TabItem[];
		value: string;
		onChange: (id: string) => void;
		ariaLabel?: string;
		bordered?: boolean;
		compact?: boolean;
		labels?: TabsLabels;
	}

	let {
		items,
		value,
		onChange,
		ariaLabel = 'Tabs',
		bordered = true,
		compact = false,
		labels
	}: Props = $props();

	let scrollEl = $state<HTMLElement | null>(null);
	let canScrollLeft = $state(false);
	let canScrollRight = $state(false);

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

	$effect(() => {
		void value;
		void items;
		updateScrollButtons();
		const el = scrollEl;
		if (el) {
			const active = el.querySelector<HTMLElement>('[aria-selected="true"]');
			if (active) {
				const left = active.offsetLeft;
				const right = left + active.offsetWidth;
				if (left < el.scrollLeft + 28) {
					el.scrollTo({ left: Math.max(0, left - 28), behavior: 'smooth' });
				} else if (right > el.scrollLeft + el.clientWidth - 28) {
					el.scrollTo({ left: right - el.clientWidth + 28, behavior: 'smooth' });
				}
			}
		}
	});

	$effect(() => {
		const el = scrollEl;
		if (!el) return;

		const resizeObserver = new ResizeObserver(updateScrollButtons);
		resizeObserver.observe(el);
		const mutationObserver = new MutationObserver(updateScrollButtons);
		mutationObserver.observe(el, { childList: true, subtree: true, characterData: true });
		window.addEventListener('resize', updateScrollButtons);

		return () => {
			resizeObserver.disconnect();
			mutationObserver.disconnect();
			window.removeEventListener('resize', updateScrollButtons);
		};
	});
</script>

<div class="tabs-wrap {bordered ? '' : 'tabs-wrap--borderless'}">
	{#if canScrollLeft}
		<div class="tabs-edge is-left">
			<button
				type="button"
				class="icon-button icon-button--bordered"
				onclick={() => scrollTabs(-1)}
				aria-label={labels?.scrollLeft ?? t('tabs.scrollLeft')}
			>
				<CanonicalIcon name="chevron-left" size={14} />
			</button>
		</div>
	{/if}

	<div class="tabs-scroll">
		<div
			class="p-tabs {bordered ? '' : 'is-borderless'} {compact ? 'is-compact' : ''}"
			role="tablist"
			aria-label={ariaLabel}
		>
			<ul class="p-tabs__list" bind:this={scrollEl} onscroll={updateScrollButtons}>
				{#each items as item (item.id)}
					{@const active = value === item.id}
					<li class="p-tabs__item">
						<button
							type="button"
							role="tab"
							aria-selected={active}
							onclick={() => onChange(item.id)}
							class="p-tabs__link"
						>
							<span>{item.label}</span>
							{#if item.count !== undefined}
								<span class="font-num u-text--muted" style="margin-left:.35rem;font-size:.6875rem;">
									{item.count}
								</span>
							{/if}
						</button>
					</li>
				{/each}
			</ul>
		</div>
	</div>

	{#if canScrollRight}
		<div class="tabs-edge is-right">
			<button
				type="button"
				class="icon-button icon-button--bordered"
				onclick={() => scrollTabs(1)}
				aria-label={labels?.scrollRight ?? t('tabs.scrollRight')}
			>
				<CanonicalIcon name="chevron-right" size={14} />
			</button>
		</div>
	{/if}
</div>
