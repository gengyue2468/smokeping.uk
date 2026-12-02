<script lang="ts">
	import { i18n, preferences, type FontStack, type Locale } from '#lib';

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
	}

	let {
		items,
		value,
		onChange,
		ariaLabel = 'Tabs',
		bordered = true,
		compact = false
	}: Props = $props();

	const itemsSignature = $derived(
		items.map((i) => `${i.id}:${i.label}:${i.count ?? ''}`).join('|')
	);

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

		function sync(currentId: string, immediate: boolean) {
			const pill = container.querySelector<HTMLDivElement>('[data-tab-pill]');
			const bar = container.querySelector<HTMLDivElement>('[data-tab-bar]');
			const activeBtn = container.querySelector<HTMLButtonElement>(`[data-tab-id="${currentId}"]`);
			if (!activeBtn) return;

			const x = activeBtn.offsetLeft;
			const width = activeBtn.offsetWidth;

			for (const el of [pill, bar]) {
				if (!el) continue;
				el.style.transition = immediate ? 'none' : TRANSITION;
				el.style.transform = `translateX(${x}px)`;
				el.style.width = `${width}px`;
				if (immediate) {
					// Flush layout so subsequent non-immediate updates animate from this exact position
					void el.offsetWidth;
					el.style.transition = TRANSITION;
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

		return {
			update(next: MotionParams) {
				const layoutChanged =
					next.signature !== prevSignature || next.font !== prevFont || next.locale !== prevLocale;
				prevSignature = next.signature;
				prevFont = next.font;
				prevLocale = next.locale;
				currentVal = next.value;

				if (layoutChanged) {
					scheduleSync(next.value, true);
				} else {
					sync(next.value, false);
				}
			},
			destroy() {
				if (rafId !== null) cancelAnimationFrame(rafId);
				ro.disconnect();
			}
		};
	}
</script>

<div
	class="no-scrollbar max-w-full overflow-x-auto {bordered ? 'border-b border-line-subtle' : ''}"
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
				class="relative z-10 inline-flex h-6 shrink-0 items-center rounded text-xs whitespace-nowrap transition-colors {compact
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
