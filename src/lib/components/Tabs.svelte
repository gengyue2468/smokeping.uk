<script lang="ts">
	import { ChevronLeft, ChevronRight } from 'svelte-radix';
	import { i18n, preferences, t, type FontStack, type Locale } from '#lib';

	export interface TabItem {
		id: string;
		label: string;
		count?: number;
	}

	interface Props {
		items: TabItem[];
		value: string;
		onChange: (id: string) => void;
		ariaLabel?: string;
		bordered?: boolean;
		compact?: boolean;
		surface?: 'default' | 'elevated';
	}

	let {
		items,
		value,
		onChange,
		ariaLabel = 'Tabs',
		bordered = true,
		compact = false,
		surface = 'default'
	}: Props = $props();

	let scrollEl = $state<HTMLDivElement | null>(null);
	let canScrollLeft = $state(false);
	let canScrollRight = $state(false);

	const itemsSignature = $derived(items.map((i) => `${i.id}:${i.label}:${i.count ?? ''}`).join('|'));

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

	interface MotionParams {
		value: string;
		signature: string;
		font: FontStack;
		locale: Locale;
	}

	function tabsMotion(container: HTMLDivElement, params: MotionParams) {
		let rafId: number | null = null;
		let currentVal = params.value;
		let prevSignature = params.signature;
		let prevFont = params.font;
		let prevLocale = params.locale;

		const TRANSITION =
			'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), width 200ms cubic-bezier(0.22, 1, 0.36, 1)';

		function sync(currentId: string, immediate: boolean, ensureVisible = false) {
			const pill = container.querySelector<HTMLDivElement>('[data-tab-pill]');
			const bar = container.querySelector<HTMLDivElement>('[data-tab-bar]');
			const activeBtn = container.querySelector<HTMLButtonElement>(`[data-tab-id="${currentId}"]`);
			updateScrollButtons();
			if (!activeBtn) return;

			const x = activeBtn.offsetLeft;
			const width = activeBtn.offsetWidth;

			for (const el of [pill, bar]) {
				if (!el) continue;
				el.style.transition = immediate ? 'none' : TRANSITION;
				el.style.transform = `translateX(${x}px)`;
				el.style.width = `${width}px`;
				if (immediate) {
					void el.offsetWidth;
					el.style.transition = TRANSITION;
				}
			}

			if (ensureVisible && scrollEl) {
				const btnLeft = activeBtn.offsetLeft;
				const btnRight = btnLeft + activeBtn.offsetWidth;
				const viewLeft = scrollEl.scrollLeft;
				const viewRight = viewLeft + scrollEl.clientWidth;
				if (btnLeft < viewLeft + 28) {
					scrollEl.scrollTo({ left: Math.max(0, btnLeft - 28), behavior: 'smooth' });
				} else if (btnRight > viewRight - 28) {
					scrollEl.scrollTo({
						left: btnRight - scrollEl.clientWidth + 28,
						behavior: 'smooth'
					});
				}
			}
		}

		function scheduleSync(targetId: string, immediate: boolean) {
			if (rafId !== null) cancelAnimationFrame(rafId);
			rafId = requestAnimationFrame(() => {
				rafId = null;
				sync(targetId, immediate);
			});
		}

		sync(params.value, true);

		const ro = new ResizeObserver(() => {
			sync(currentVal, true);
		});
		ro.observe(container);
		if (scrollEl) ro.observe(scrollEl);

		return {
			update(next: MotionParams) {
				const layoutChanged =
					next.signature !== prevSignature ||
					next.font !== prevFont ||
					next.locale !== prevLocale;
				const valueChanged = next.value !== currentVal;
				prevSignature = next.signature;
				prevFont = next.font;
				prevLocale = next.locale;
				currentVal = next.value;

				if (layoutChanged) {
					scheduleSync(next.value, true);
				} else {
					sync(next.value, false, valueChanged);
				}
			},
			destroy() {
				if (rafId !== null) cancelAnimationFrame(rafId);
				ro.disconnect();
			}
		};
	}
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
				aria-label={t('common.scrollTabsLeft')}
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
				signature: itemsSignature,
				font: preferences.font,
				locale: i18n.locale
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
						<span class="ml-1.5 text-[11px] text-ink-muted tabular-nums">{item.count}</span>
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
				aria-label={t('common.scrollTabsRight')}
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
