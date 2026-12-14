export interface TabItem {
	id: string;
	label: string;
	count?: number;
}

export interface TabsMotionParams {
	value: string;
	signature: string;
}

const TRANSITION =
	'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), width 200ms cubic-bezier(0.22, 1, 0.36, 1)';

export function createTabsMotion(
	getScrollEl: () => HTMLDivElement | null,
	updateScrollButtons: () => void
) {
	return function tabsMotion(container: HTMLDivElement, params: TabsMotionParams) {
		let rafId: number | null = null;
		let currentVal = params.value;
		let prevSignature = params.signature;

		function sync(currentId: string, immediate: boolean, ensureVisible = false) {
			const pill = container.querySelector<HTMLDivElement>('[data-tab-pill]');
			const bar = container.querySelector<HTMLDivElement>('[data-tab-bar]');
			const activeBtn = container.querySelector<HTMLButtonElement>(
				`[data-tab-id="${CSS.escape(currentId)}"]`
			);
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

			const scrollEl = getScrollEl();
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

		const ro = new ResizeObserver(() => sync(currentVal, true));
		ro.observe(container);
		const scrollEl = getScrollEl();
		if (scrollEl) ro.observe(scrollEl);

		return {
			update(next: TabsMotionParams) {
				const layoutChanged = next.signature !== prevSignature;
				const valueChanged = next.value !== currentVal;
				prevSignature = next.signature;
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
	};
}
