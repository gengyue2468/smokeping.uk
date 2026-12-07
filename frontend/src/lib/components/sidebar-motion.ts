import { animate } from 'motion';
import { resolveNavDisplay, type Locale } from '../config/index.js';
import type { NavId, NavItem, SidebarGroup } from '../utils/navigation.js';
import type { FontStack } from '../stores/store.svelte.js';

export const SIDEBAR_WIDTH = 268;
export const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const NAV_BTN_BASE_WIDTH = 28;
const NAV_BTN_GAP = 2;
const NAV_LABEL_GAP = 5;
const NAV_LABEL_EXTRA_PAD = 2;

export interface MajorSection {
	id: NavId;
	label: string;
	subgroups: SidebarGroup[];
	flat: boolean;
}

export function groupIntoMajorSections(
	list: SidebarGroup[],
	navItems: NavItem[],
	locale: Locale
): MajorSection[] {
	const navById = new Map<string, NavItem>(navItems.map((n) => [n.id, n]));
	const order: NavId[] = navItems.filter((n) => n.id !== 'home').map((n) => n.id);
	const byNav = new Map<NavId, SidebarGroup[]>();

	for (const g of list) {
		const bucket = byNav.get(g.navId) ?? [];
		bucket.push(g);
		byNav.set(g.navId, bucket);
		if (!order.includes(g.navId)) {
			order.push(g.navId);
		}
	}

	const sections: MajorSection[] = [];
	for (const id of order) {
		const subgroups = byNav.get(id);
		if (!subgroups || subgroups.length === 0) continue;
		const navItem = navById.get(id) ?? { id, label: subgroups[0].label, icon: 'folder' as const };
		const rawLabel = navItem.label;
		const { label } = resolveNavDisplay(navItem, locale);
		const flat = subgroups.length === 1 && subgroups[0].label === rawLabel;
		sections.push({ id, label, subgroups, flat });
	}
	return sections;
}

export interface NavMotionParams {
	nav: NavId;
	items: NavItem[];
	itemsKey: string;
	font: FontStack;
	locale: Locale;
}

export function createNavMotionAction(
	getScrollEl: () => HTMLDivElement | null,
	updateScrollButtons: () => void
) {
	return function navMotion(container: HTMLDivElement, params: NavMotionParams) {
		let running: Array<{ stop: () => void }> = [];
		let scrollCheckTimer: ReturnType<typeof setTimeout> | null = null;

		function stopAll() {
			for (const anim of running) anim.stop();
			running = [];
			if (scrollCheckTimer !== null) {
				clearTimeout(scrollCheckTimer);
				scrollCheckTimer = null;
			}
		}

		function ensureNavVisible(targetX: number, targetWidth: number) {
			const el = getScrollEl();
			if (!el) return;
			const pad = 28;
			const itemLeft = targetX;
			const itemRight = targetX + targetWidth;
			const viewLeft = el.scrollLeft;
			const viewRight = viewLeft + el.clientWidth;

			if (itemLeft < viewLeft + pad) {
				el.scrollTo({ left: Math.max(0, itemLeft - pad), behavior: 'smooth' });
			} else if (itemRight > viewRight - pad) {
				el.scrollTo({ left: itemRight - el.clientWidth + pad, behavior: 'smooth' });
			}
		}

		function apply(currentNav: NavId, items: NavItem[], immediate: boolean, ensureVisible = false) {
			stopAll();

			const activeIndex = items.findIndex((item) => item.id === currentNav);
			if (activeIndex === -1) return;

			const pill = container.querySelector<HTMLDivElement>('[data-nav-pill]');
			const activeText = container.querySelector<HTMLSpanElement>(
				`[data-nav-text="${CSS.escape(currentNav)}"]`
			);
			const activeTextWidth = activeText ? Math.ceil(activeText.getBoundingClientRect().width) : 0;
			const targetX = activeIndex * (NAV_BTN_BASE_WIDTH + NAV_BTN_GAP);
			const targetWidth =
				NAV_BTN_BASE_WIDTH + NAV_LABEL_GAP + activeTextWidth + NAV_LABEL_EXTRA_PAD;

			if (immediate) {
				if (pill) {
					pill.style.transform = `translateX(${targetX}px)`;
					pill.style.width = `${targetWidth}px`;
				}
				for (const item of items) {
					const escaped = CSS.escape(item.id);
					const wrap = container.querySelector<HTMLSpanElement>(`[data-nav-wrap="${escaped}"]`);
					const text = container.querySelector<HTMLSpanElement>(`[data-nav-text="${escaped}"]`);
					if (!wrap || !text) continue;
					const isCurrent = item.id === currentNav;
					const textW = Math.ceil(text.getBoundingClientRect().width);
					wrap.style.width = isCurrent ? `${textW + NAV_LABEL_EXTRA_PAD}px` : '0px';
					wrap.style.marginLeft = isCurrent ? `${NAV_LABEL_GAP}px` : '0px';
					wrap.style.opacity = isCurrent ? '1' : '0';
				}
				updateScrollButtons();
				if (ensureVisible) ensureNavVisible(targetX, targetWidth);
				return;
			}

			if (pill) {
				running.push(
					animate(
						pill,
						{ x: targetX, width: `${targetWidth}px` },
						{ duration: 0.22, ease: EASE_OUT_EXPO }
					)
				);
			}

			for (const item of items) {
				const escaped = CSS.escape(item.id);
				const wrap = container.querySelector<HTMLSpanElement>(`[data-nav-wrap="${escaped}"]`);
				const text = container.querySelector<HTMLSpanElement>(`[data-nav-text="${escaped}"]`);
				if (!wrap || !text) continue;
				const isCurrent = item.id === currentNav;
				const textW = Math.ceil(text.getBoundingClientRect().width);
				running.push(
					animate(
						wrap,
						{
							width: isCurrent ? `${textW + NAV_LABEL_EXTRA_PAD}px` : '0px',
							marginLeft: isCurrent ? `${NAV_LABEL_GAP}px` : '0px',
							opacity: isCurrent ? 1 : 0
						},
						{ duration: 0.22, ease: EASE_OUT_EXPO }
					)
				);
			}

			if (ensureVisible) ensureNavVisible(targetX, targetWidth);
			updateScrollButtons();
			scrollCheckTimer = setTimeout(() => {
				scrollCheckTimer = null;
				updateScrollButtons();
			}, 240);
		}

		let prevNav = params.nav;
		let prevFont = params.font;
		let prevLocale = params.locale;
		let prevItemsKey = params.itemsKey;
		apply(params.nav, params.items, true);

		const ro = new ResizeObserver(() => updateScrollButtons());
		ro.observe(container);
		const scrollEl = getScrollEl();
		if (scrollEl) ro.observe(scrollEl);

		return {
			update(next: NavMotionParams) {
				const layoutChanged =
					next.font !== prevFont || next.locale !== prevLocale || next.itemsKey !== prevItemsKey;
				const navChanged = next.nav !== prevNav;
				prevNav = next.nav;
				prevFont = next.font;
				prevLocale = next.locale;
				prevItemsKey = next.itemsKey;
				if (layoutChanged) {
					requestAnimationFrame(() => apply(next.nav, next.items, true, navChanged));
				} else {
					apply(next.nav, next.items, false, navChanged);
				}
			},
			destroy() {
				stopAll();
				ro.disconnect();
			}
		};
	};
}
