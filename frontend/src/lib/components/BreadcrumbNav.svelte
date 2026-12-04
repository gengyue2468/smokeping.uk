<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { NavigationMenu } from 'bits-ui';
	import { Check, MagnifyingGlass } from 'svelte-radix';
	import ChartMetricIcon from '#lib/components/ChartMetricIcon.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import { stripLabelPrefix, t } from '#lib';

	export interface BreadcrumbSibling {
		id: string;
		label: string;
		href: string;
		active: boolean;
		chartId?: string;
	}

	export interface BreadcrumbCrumb {
		label: string;
		href?: string;
		chartId?: string;
		siblings: BreadcrumbSibling[];
	}

	interface Props {
		crumbs: BreadcrumbCrumb[];
		mobile?: boolean;
	}

	let { crumbs, mobile = false }: Props = $props();

	let openValue = $state('');
	let query = $state('');
	let rootEl = $state<HTMLDivElement | null>(null);
	let panelX = $state(0);
	let animateSlide = $state(false);
	let prevOpen = '';

	$effect(() => {
		const next = openValue;
		query = '';

		if (next && rootEl) {
			const trigger = rootEl.querySelector<HTMLElement>(`[data-crumb-trigger="${next}"]`);
			if (trigger) {
				const rootRect = rootEl.getBoundingClientRect();
				const triggerRect = trigger.getBoundingClientRect();
				const nextX = Math.max(0, Math.round(triggerRect.left - rootRect.left));
				animateSlide = prevOpen !== '' && prevOpen !== next;
				panelX = nextX;
			}
		} else {
			animateSlide = false;
		}
		prevOpen = next;
	});

	function filterSiblings(siblings: BreadcrumbSibling[], q: string): BreadcrumbSibling[] {
		const term = q.trim().toLowerCase();
		if (!term) return siblings;
		return siblings.filter((s) => {
			const plain = stripLabelPrefix(s.label).toLowerCase();
			return (
				plain.includes(term) ||
				s.label.toLowerCase().includes(term) ||
				s.id.toLowerCase().includes(term)
			);
		});
	}

	function handleInputKeydown(event: KeyboardEvent, filtered: BreadcrumbSibling[]) {
		if (event.key === 'Escape') {
			event.preventDefault();
			openValue = '';
		} else if (event.key === 'Enter' && filtered.length > 0) {
			event.preventDefault();
			const target = filtered[0];
			openValue = '';
			void goto(target.href);
		}
	}

	function easeOutExpo(tVal: number): number {
		return tVal === 1 ? 1 : 1 - Math.pow(2, -10 * tVal);
	}

	function viewportTransition(
		_node: Element,
		params: { duration?: number } = {}
	): TransitionConfig {
		return {
			duration: params.duration ?? 140,
			easing: easeOutExpo,
			css: (tVal) =>
				`opacity: ${tVal}; transform: translateY(${(1 - tVal) * -4}px) scale(${0.97 + 0.03 * tVal});`
		};
	}

	function contentSwap(_node: Element): TransitionConfig {
		return {
			duration: 120,
			easing: easeOutExpo,
			css: (tVal) => `opacity: ${tVal};`
		};
	}
</script>

{#if crumbs.length > 0}
	<div bind:this={rootEl} class="relative min-w-0">
		<NavigationMenu.Root
			bind:value={openValue}
			delayDuration={120}
			skipDelayDuration={350}
			class="min-w-0"
		>
			<NavigationMenu.List class="flex min-w-0 items-center">
				{#each crumbs as crumb, idx (`${crumb.label}-${idx}`)}
					{@const isLast = idx === crumbs.length - 1}
					{@const hasMenu = !mobile && crumb.siblings.length > 1}
					{@const itemKey = String(idx)}
					{@const filtered = filterSiblings(crumb.siblings, query)}

					<NavigationMenu.Item
						value={itemKey}
						openOnHover={hasMenu}
						class="min-w-0 items-center {isLast ? 'inline-flex' : 'hidden sm:inline-flex'}"
					>
						<span aria-hidden="true" class="px-1 text-ink-muted select-none">/</span>

						{#if hasMenu}
							<NavigationMenu.Trigger
								data-crumb-trigger={itemKey}
								onclick={() => {
									if (crumb.href) {
										openValue = '';
										void goto(crumb.href);
									}
								}}
								class="inline-flex h-6 min-w-0 items-center rounded px-1.5 transition-colors hover:bg-surface-hover data-[state=open]:bg-surface-hover {isLast
									? 'max-w-52 font-medium text-ink'
									: 'max-w-44 text-ink-secondary hover:text-ink data-[state=open]:text-ink'}"
							>
								{#if crumb.chartId}
									<span class="inline-flex min-w-0 items-center gap-1.5">
										<ChartMetricIcon chartId={crumb.chartId} />
										<span class="truncate">{crumb.label}</span>
									</span>
								{:else}
									<TargetLabel text={crumb.label} />
								{/if}
							</NavigationMenu.Trigger>

							<NavigationMenu.Content>
								<div in:contentSwap class="w-60 p-1.5 text-xs text-ink">
									<!-- Top filter input -->
									<div class="relative mb-1.5">
										<MagnifyingGlass
											class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-muted"
										/>
										<input
											bind:value={query}
											type="text"
											placeholder={t('common.filterPlaceholder')}
											aria-label={t('common.filterPlaceholder')}
											onkeydown={(e) => handleInputKeydown(e, filtered)}
											class="h-7 w-full rounded border border-line bg-surface-elevated pr-2.5 pl-7.5 text-xs text-ink transition-[border-color,box-shadow] outline-none placeholder:text-ink-muted focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none focus-visible:outline-none"
										/>
									</div>

									<!-- Sibling list -->
									<div class="sidebar-scroll max-h-60 space-y-0.5 overflow-y-auto">
										{#if filtered.length === 0}
											<p class="py-4 text-center text-[11px] text-ink-muted">
												{t('common.noMatchingItems')}
											</p>
										{:else}
											{#each filtered as sib (sib.id)}
												<a
													href={sib.href}
													onclick={() => (openValue = '')}
													aria-current={sib.active ? 'page' : undefined}
													class="flex items-center justify-between gap-2 rounded px-2 py-1.5 transition-colors {sib.active
														? 'bg-surface-active font-medium text-ink'
														: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
												>
													{#if sib.chartId}
														<span class="inline-flex min-w-0 flex-1 items-center gap-1.5">
															<ChartMetricIcon chartId={sib.chartId} />
															<span class="truncate">{sib.label}</span>
														</span>
													{:else}
														<TargetLabel text={sib.label} class="min-w-0 flex-1" />
													{/if}
													{#if sib.active}
														<Check class="size-3 shrink-0 text-accent" />
													{/if}
												</a>
											{/each}
										{/if}
									</div>
								</div>
							</NavigationMenu.Content>
						{:else if crumb.href}
							<a
								href={crumb.href}
								class="inline-flex h-6 max-w-44 min-w-0 items-center rounded px-1.5 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
							>
								{#if crumb.chartId}
									<span class="inline-flex min-w-0 items-center gap-1.5">
										<ChartMetricIcon chartId={crumb.chartId} />
										<span class="truncate">{crumb.label}</span>
									</span>
								{:else}
									<TargetLabel text={crumb.label} />
								{/if}
							</a>
						{:else}
							<span
								class="inline-flex h-6 max-w-52 min-w-0 items-center rounded px-1.5 font-medium text-ink"
							>
								{#if crumb.chartId}
									<span class="inline-flex min-w-0 items-center gap-1.5">
										<ChartMetricIcon chartId={crumb.chartId} />
										<span class="truncate">{crumb.label}</span>
									</span>
								{:else}
									<TargetLabel text={crumb.label} />
								{/if}
							</span>
						{/if}
					</NavigationMenu.Item>
				{/each}
			</NavigationMenu.List>

			<!-- Shared Viewport container: stays mounted & glides smoothly between breadcrumbs -->
			<div
				class="pointer-events-none absolute top-full left-0 z-60 pt-1.5 {animateSlide
					? 'transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
					: ''}"
				style="transform: translateX({panelX}px);"
			>
				<NavigationMenu.Viewport forceMount>
					{#snippet child({ props })}
						{#if openValue !== ''}
							<div
								{...props}
								in:viewportTransition={{ duration: 140 }}
								out:viewportTransition={{ duration: 100 }}
								class="pointer-events-auto overflow-hidden rounded-md border border-line bg-surface-elevated outline-none"
								style="box-shadow: var(--shadow-popover);"
							></div>
						{/if}
					{/snippet}
				</NavigationMenu.Viewport>
			</div>
		</NavigationMenu.Root>
	</div>
{/if}
