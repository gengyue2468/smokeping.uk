<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { Dialog as BitsDialog } from 'bits-ui';
	import {
		Check,
		ArrowTopRight,
		Link2,
		MagnifyingGlass,
		MixerHorizontal,
		PanelRight
	} from 'svelte-radix';
	import ChartPreview from '#lib/components/ChartPreview.svelte';
	import Tabs, { type TabItem } from '#lib/components/Tabs.svelte';
	import TargetLabel from '#lib/components/TargetLabel.svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import {
		chartHref,
		i18n,
		preferences,
		resolveChartLabel,
		resolveGroupLabel,
		resolveTargetLabel,
		siteConfig,
		smokepingStore,
		stripLabelPrefix,
		t,
		targetHref,
		theme,
		toast
	} from '#lib';

	interface Props {
		open: boolean;
	}

	let { open = $bindable(false) }: Props = $props();

	let query = $state('');
	let selectedIndex = $state(0);
	let showPreview = $state(true);
	let showFilters = $state(true);
	let scopeFilter = $state<'all' | PaletteSection>('all');
	let lossOnly = $state(false);
	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;

	let inputEl = $state<HTMLInputElement | null>(null);
	let listEl = $state<HTMLDivElement | null>(null);

	type PaletteSection = 'Targets' | 'Groups' | 'Rankings' | 'Commands';

	interface PaletteItem {
		id: string;
		section: PaletteSection;
		label: string;
		subtitle?: string;
		badge?: string;
		badgeTone?: 'normal' | 'warn' | 'danger';
		hasLoss?: boolean;
		targetId?: string;
		groupId?: string;
		chartId?: string;
		href?: string;
		keywords: string;
		description?: string;
		action?: () => void;
	}

	function easeOutExpo(t: number): number {
		return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
	}

	function overlayTransition(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		return {
			duration: params.duration ?? 150,
			easing: easeOutExpo,
			css: (t) => `opacity: ${t};`
		};
	}

	function panelTransition(_node: Element, params: { duration?: number } = {}): TransitionConfig {
		return {
			duration: params.duration ?? 180,
			easing: easeOutExpo,
			css: (t) =>
				`opacity: ${t}; transform: translateY(${(1 - t) * -8}px) scale(${0.97 + 0.03 * t});`
		};
	}

	function collapseY(node: Element): TransitionConfig {
		const height = parseFloat(getComputedStyle(node).height);
		return {
			duration: 170,
			easing: easeOutExpo,
			css: (t) => `overflow: hidden; opacity: ${t}; height: ${t * height}px;`
		};
	}

	function previewPaneTransition(
		_node: Element,
		params: { duration?: number } = {}
	): TransitionConfig {
		return {
			duration: params.duration ?? 180,
			easing: easeOutExpo,
			css: (t) =>
				`opacity: ${t}; transform: translateX(${(1 - t) * 10}px) scale(${0.98 + 0.02 * t});`
		};
	}

	function formatMsNum(value: number): string {
		if (value < 10) return value.toFixed(2);
		if (value < 100) return value.toFixed(1);
		return String(Math.round(value));
	}

	function targetSummaryBadge(targetId: string): {
		badge?: string;
		badgeTone?: 'normal' | 'warn' | 'danger';
		hasLoss: boolean;
	} {
		const target = smokepingStore.targetById.get(targetId);
		if (!target || target.sources.length === 0) return { hasLoss: false };

		const medians: number[] = [];
		let maxLoss = 0;
		for (const srcId of target.sources) {
			const sample = smokepingStore.sampleMap.get(`${targetId}::${srcId}`);
			if (!sample || !sample.available || sample.stale) continue;
			if (sample.medianMs !== null) medians.push(sample.medianMs);
			if (sample.lossPercent !== null && sample.lossPercent > maxLoss) {
				maxLoss = sample.lossPercent;
			}
		}

		if (maxLoss >= 50) {
			return {
				badge: t('common.lossPercent', { pct: Math.round(maxLoss) }),
				badgeTone: 'danger',
				hasLoss: true
			};
		}
		if (medians.length > 0) {
			medians.sort((a, b) => a - b);
			const med = medians[Math.floor(medians.length / 2)];
			return {
				badge: `${formatMsNum(med)} ms`,
				badgeTone: maxLoss > 0 ? 'warn' : 'normal',
				hasLoss: maxLoss > 0
			};
		}
		return { hasLoss: maxLoss > 0 };
	}

	const allItems = $derived.by<PaletteItem[]>(() => {
		const items: PaletteItem[] = [];
		const manifest = smokepingStore.manifest;

		// 1. Leaf targets
		for (const group of smokepingStore.sidebarGroups) {
			if (group.navId === 'chart') continue;
			const localizedGroup = resolveGroupLabel(group.id, group.label, i18n.locale);
			for (const item of group.items) {
				if (!item.targetId) continue;
				const { badge, badgeTone, hasLoss } = targetSummaryBadge(item.targetId);
				const localizedLabel = resolveTargetLabel(item.targetId, item.label, i18n.locale);
				items.push({
					id: item.id,
					section: 'Targets',
					label: localizedLabel,
					subtitle: localizedGroup,
					badge,
					badgeTone,
					hasLoss,
					targetId: item.targetId,
					href: targetHref(item.targetId),
					keywords:
						`${item.label} ${localizedLabel} ${item.title} ${group.label} ${localizedGroup} ${item.targetId} ${item.probe ?? ''}`.toLowerCase()
				});
			}
		}

		// 2. Groups / Containers
		if (manifest) {
			for (const t of manifest.targets) {
				if (t.id === '' || t.sources.length > 0) continue;
				const parentTarget = t.parent ? smokepingStore.targetById.get(t.parent) : null;
				const localizedLabel = resolveGroupLabel(t.id, t.menu, i18n.locale);
				const localizedParent = parentTarget
					? resolveGroupLabel(parentTarget.id, parentTarget.menu, i18n.locale)
					: undefined;
				items.push({
					id: `group:${t.id}`,
					section: 'Groups',
					label: localizedLabel,
					subtitle: localizedParent,
					groupId: t.id,
					href: targetHref(t.id),
					keywords: `${t.menu} ${localizedLabel} ${t.title} ${t.id} group`.toLowerCase()
				});
			}

			// 3. Rankings
			for (const chart of manifest.presentation.charts) {
				const rawLabel = chart.title ?? chart.menu ?? chart.id;
				const label = resolveChartLabel(chart.id, rawLabel, i18n.locale);
				items.push({
					id: `chart:${chart.id}`,
					section: 'Rankings',
					label,
					subtitle: `Top ${chart.limit} / ${chart.unit}`,
					chartId: chart.id,
					href: chartHref(chart.id),
					keywords:
						`${label} ${rawLabel} ${chart.menu ?? ''} ${chart.id} chart ranking 排行 榜单`.toLowerCase()
				});
			}
		}

		// 4. Quick commands
		items.push(
			{
				id: 'cmd:home',
				section: 'Commands',
				label: t('cmd.goHome'),
				description: t('cmd.goHomeDesc'),
				href: '/',
				keywords: 'home overview dashboard 首页 总览'
			},
			{
				id: 'cmd:refresh',
				section: 'Commands',
				label: t('cmd.refresh'),
				description: t('cmd.refreshDesc'),
				keywords: 'refresh reload update sync 刷新 更新',
				action: () => smokepingStore.refreshAll(true)
			},
			{
				id: 'cmd:width',
				section: 'Commands',
				label: preferences.fullWidth ? t('cmd.disableFullWidth') : t('cmd.enableFullWidth'),
				description: t('cmd.fullWidthDesc'),
				keywords: 'full width layout wide narrow 全宽 宽度',
				action: () => {
					preferences.toggleFullWidth();
					toast.info(
						preferences.fullWidth ? t('toast.fullWidthEnabled') : t('toast.standardWidth')
					);
				}
			},
			{
				id: 'cmd:theme-dark',
				section: 'Commands',
				label: t('cmd.themeDark'),
				description: t('cmd.themeDarkDesc'),
				keywords: 'theme dark mode appearance 主题 深色 暗色',
				action: () => {
					theme.set('dark');
					toast.info(t('toast.themeDark'));
				}
			},
			{
				id: 'cmd:theme-light',
				section: 'Commands',
				label: t('cmd.themeLight'),
				description: t('cmd.themeLightDesc'),
				keywords: 'theme light mode appearance 主题 浅色 亮色',
				action: () => {
					theme.set('light');
					toast.info(t('toast.themeLight'));
				}
			},
			{
				id: 'cmd:theme-system',
				section: 'Commands',
				label: t('cmd.themeAuto'),
				description: t('cmd.themeAutoDesc'),
				keywords: 'theme auto system appearance 主题 自动 系统',
				action: () => {
					theme.set('system');
					toast.info(t('toast.themeSystem'));
				}
			},
			{
				id: 'cmd:font-mono',
				section: 'Commands',
				label: t('cmd.fontMono'),
				description: t('cmd.fontMonoDesc'),
				keywords: 'font mono monospace ibm plex 字体 等宽',
				action: () => {
					preferences.setFont('mono');
					toast.info(t('toast.fontMono'));
				}
			},
			{
				id: 'cmd:font-sans',
				section: 'Commands',
				label: t('cmd.fontSans'),
				description: t('cmd.fontSansDesc'),
				keywords: 'font sans ibm plex 字体 无衬线',
				action: () => {
					preferences.setFont('sans');
					toast.info(t('toast.fontSans'));
				}
			},
			{
				id: 'cmd:font-serif',
				section: 'Commands',
				label: t('cmd.fontSerif'),
				description: t('cmd.fontSerifDesc'),
				keywords: 'font serif ibm plex 字体 衬线',
				action: () => {
					preferences.setFont('serif');
					toast.info(t('toast.fontSerif'));
				}
			},
			{
				id: 'cmd:lang-en',
				section: 'Commands',
				label: t('cmd.langEn'),
				description: t('cmd.langEnDesc'),
				keywords: 'language english en i18n 语言 英文 英语',
				action: () => {
					i18n.set('en');
					toast.info(t('toast.languageChanged', { label: 'English' }));
				}
			},
			{
				id: 'cmd:lang-zh-tw',
				section: 'Commands',
				label: t('cmd.langZhTw'),
				description: t('cmd.langZhTwDesc'),
				keywords: 'language chinese zh tw hk hant i18n 语言 語言 中文 繁体 繁體 正体 正體',
				action: () => {
					i18n.set('zh-TW');
					toast.info(t('toast.languageChanged', { label: '正體中文' }));
				}
			},
			{
				id: 'cmd:lang-zh',
				section: 'Commands',
				label: t('cmd.langZh'),
				description: t('cmd.langZhDesc'),
				keywords: 'language chinese zh cn i18n 语言 中文 简体',
				action: () => {
					i18n.set('zh-CN');
					toast.info(t('toast.languageChanged', { label: '简体中文' }));
				}
			},
			{
				id: 'cmd:ui-modern',
				section: 'Commands',
				label: t('cmd.uiModern'),
				description: t('cmd.uiModernDesc'),
				keywords: 'ui interface theme modern notion 界面 现代 风格',
				action: () => {
					preferences.setUiTheme('modern');
					toast.info(t('toast.uiModern'));
				}
			},
			{
				id: 'cmd:ui-legacy',
				section: 'Commands',
				label: t('cmd.uiLegacy'),
				description: t('cmd.uiLegacyDesc'),
				keywords: 'ui interface theme legacy classic old web smokeping 界面 复古 经典 老式',
				action: () => {
					preferences.setUiTheme('legacy');
					toast.info(t('toast.uiLegacy'));
				}
			}
		);

		return items;
	});

	const filteredItems = $derived.by<PaletteItem[]>(() => {
		let pool = allItems;
		if (scopeFilter !== 'all') {
			pool = pool.filter((i) => i.section === scopeFilter);
		}
		if (lossOnly) {
			pool = pool.filter((i) => i.hasLoss);
		}

		const q = query.trim().toLowerCase();
		if (!q) {
			if (scopeFilter !== 'all' || lossOnly) return pool.slice(0, 40);
			const topTargets = pool.filter((i) => i.section === 'Targets').slice(0, 8);
			const topGroups = pool.filter((i) => i.section === 'Groups').slice(0, 4);
			const topRankings = pool.filter((i) => i.section === 'Rankings').slice(0, 4);
			const topCommands = pool.filter((i) => i.section === 'Commands').slice(0, 4);
			return [...topTargets, ...topGroups, ...topRankings, ...topCommands];
		}

		const terms = q.split(/\s+/).filter(Boolean);
		return pool
			.filter((item) => terms.every((term) => item.keywords.includes(term)))
			.sort((a, b) => {
				const aPrefix = a.label.toLowerCase().startsWith(q) ? 0 : 1;
				const bPrefix = b.label.toLowerCase().startsWith(q) ? 0 : 1;
				return aPrefix - bPrefix;
			})
			.slice(0, 40);
	});

	const groupedResults = $derived.by(() => {
		const order: PaletteSection[] = ['Targets', 'Groups', 'Rankings', 'Commands'];
		const result: Array<{
			section: PaletteSection;
			items: Array<PaletteItem & { flatIndex: number }>;
		}> = [];
		let idx = 0;
		for (const section of order) {
			const bucket = filteredItems
				.filter((i) => i.section === section)
				.map((item) => ({ ...item, flatIndex: idx++ }));
			if (bucket.length > 0) {
				result.push({ section, items: bucket });
			}
		}
		return result;
	});

	const flatOrderedItems = $derived(groupedResults.flatMap((g) => g.items));
	const activeItem = $derived(flatOrderedItems[selectedIndex] ?? null);

	$effect(() => {
		if (open) {
			query = '';
			selectedIndex = 0;
			scopeFilter = 'all';
			lossOnly = false;
			requestAnimationFrame(() => inputEl?.focus());
		}
	});

	$effect(() => {
		void query;
		void scopeFilter;
		void lossOnly;
		selectedIndex = 0;
	});

	$effect(() => {
		const idx = selectedIndex;
		if (!listEl) return;
		const el = listEl.querySelector<HTMLElement>(`[data-palette-idx="${idx}"]`);
		el?.scrollIntoView({ block: 'nearest' });
	});

	function runItem(item: PaletteItem, newTab = false) {
		open = false;
		if (item.href) {
			if (newTab) {
				window.open(item.href, '_blank', 'noopener,noreferrer');
			} else {
				void goto(item.href);
			}
			return;
		}
		item.action?.();
	}

	async function copyActiveLink() {
		if (!activeItem?.href) return;
		try {
			const abs = new URL(activeItem.href, window.location.origin).href;
			await navigator.clipboard.writeText(abs);
			copied = true;
			toast.success(t('toast.linkCopied'));
			if (copyTimer) clearTimeout(copyTimer);
			copyTimer = setTimeout(() => {
				copied = false;
				copyTimer = null;
			}, 1500);
		} catch {
			toast.error(t('toast.copyFailed'));
		}
	}

	function handleInputKeydown(event: KeyboardEvent) {
		const total = flatOrderedItems.length;
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			if (total > 0) selectedIndex = (selectedIndex + 1) % total;
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			if (total > 0) selectedIndex = (selectedIndex - 1 + total) % total;
		} else if (event.key === 'Enter') {
			event.preventDefault();
			if (activeItem) {
				runItem(activeItem, event.ctrlKey || event.metaKey);
			}
		}
	}

	function sectionLabel(section: PaletteSection): string {
		if (section === 'Targets') return t('palette.scopeTargets');
		if (section === 'Groups') return t('palette.scopeGroups');
		if (section === 'Rankings') return t('palette.scopeRankings');
		return t('palette.scopeCommands');
	}

	const SCOPE_TABS = $derived<TabItem[]>([
		{ id: 'all', label: t('palette.scopeAll') },
		{ id: 'Targets', label: t('palette.scopeTargets') },
		{ id: 'Groups', label: t('palette.scopeGroups') },
		{ id: 'Rankings', label: t('palette.scopeRankings') },
		{ id: 'Commands', label: t('palette.scopeCommands') }
	]);
</script>

<BitsDialog.Root bind:open>
	<BitsDialog.Portal>
		<BitsDialog.Overlay forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						in:overlayTransition={{ duration: 150 }}
						out:overlayTransition={{ duration: 120 }}
						class="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]"
					></div>
				{/if}
			{/snippet}
		</BitsDialog.Overlay>

		<BitsDialog.Content forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						class="fixed top-[6svh] left-1/2 z-50 w-[calc(100vw-1.25rem)] -translate-x-1/2 transition-[max-width] duration-200 ease-out outline-none sm:top-[10svh] sm:w-[calc(100vw-2rem)] {showPreview
							? 'max-w-4xl'
							: 'max-w-2xl'}"
					>
						<div
							in:panelTransition={{ duration: 180 }}
							out:panelTransition={{ duration: 130 }}
							class="flex h-[82svh] max-h-[620px] flex-col overflow-hidden rounded-md border border-line bg-surface-elevated text-ink sm:h-[74svh]"
							style="box-shadow: var(--shadow-popover);"
						>
							<BitsDialog.Title class="sr-only">
								{t('palette.title', { site: siteConfig.title })}
							</BitsDialog.Title>

							<!-- Top Notion search input bar -->
							<div
								class="flex h-11 shrink-0 items-center gap-2.5 border-b border-line-subtle px-3.5"
							>
								<MagnifyingGlass class="size-4 shrink-0 text-ink-muted" />
								<input
									bind:this={inputEl}
									bind:value={query}
									onkeydown={handleInputKeydown}
									type="text"
									placeholder={t('palette.placeholder', { site: siteConfig.title })}
									aria-label={t('palette.title', { site: siteConfig.title })}
									class="min-w-0 flex-1 bg-transparent text-[13px] text-ink placeholder:text-ink-muted focus:outline-none"
								/>

								<div class="flex shrink-0 items-center gap-1">
									<Tooltip
										text={showPreview ? t('palette.hidePreview') : t('palette.showPreview')}
										side="bottom"
									>
										{#snippet trigger({ props: tipProps })}
											<button
												{...tipProps}
												type="button"
												onclick={() => (showPreview = !showPreview)}
												aria-label={showPreview
													? t('palette.hidePreview')
													: t('palette.showPreview')}
												class="hidden size-6 items-center justify-center rounded transition-colors md:flex {showPreview
													? 'bg-accent-soft text-accent'
													: 'text-ink-muted hover:bg-surface-hover hover:text-ink'}"
											>
												<PanelRight class="size-3.5" />
											</button>
										{/snippet}
									</Tooltip>

									<Tooltip
										text={showFilters ? t('palette.hideFilters') : t('palette.showFilters')}
										side="bottom"
									>
										{#snippet trigger({ props: tipProps })}
											<button
												{...tipProps}
												type="button"
												onclick={() => (showFilters = !showFilters)}
												aria-label={showFilters
													? t('palette.hideFilters')
													: t('palette.showFilters')}
												class="flex size-6 items-center justify-center rounded transition-colors {showFilters
													? 'bg-accent-soft text-accent'
													: 'text-ink-muted hover:bg-surface-hover hover:text-ink'}"
											>
												<MixerHorizontal class="size-3.5" />
											</button>
										{/snippet}
									</Tooltip>
								</div>
							</div>

							<!-- Notion-style filter row (reusing Tabs) -->
							{#if showFilters}
								<div
									transition:collapseY
									class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-3 pt-1.5"
								>
									<Tabs
										items={SCOPE_TABS}
										value={scopeFilter}
										onChange={(id) => (scopeFilter = id as 'all' | PaletteSection)}
										ariaLabel="Search scope"
										bordered={false}
										compact
										surface="elevated"
									/>

									<button
										type="button"
										onclick={() => (lossOnly = !lossOnly)}
										class="mb-1.5 inline-flex h-6 items-center rounded px-2 text-[11px] transition-colors {lossOnly
											? 'bg-status-error-bg/80 font-medium text-status-error'
											: 'text-ink-secondary hover:bg-surface-hover hover:text-ink'}"
									>
										{t('palette.lossOnly')}
									</button>
								</div>
							{/if}

							<!-- Main body: left results list + right Notion live preview card -->
							<div
								class="grid min-h-0 flex-1 grid-cols-1 {showPreview
									? 'md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]'
									: ''}"
							>
								<!-- Left results list -->
								<div bind:this={listEl} class="sidebar-scroll min-h-0 overflow-y-auto p-2">
									{#if groupedResults.length === 0}
										<p class="py-12 text-center text-xs text-ink-muted">
											{t('common.noMatchingResults')}
										</p>
									{:else}
										{#each groupedResults as group (group.section)}
											<div class="mb-3 last:mb-0">
												<div class="px-2 py-1 text-[11px] font-medium text-ink-muted">
													{sectionLabel(group.section)}
												</div>
												<div class="space-y-0.5">
													{#each group.items as item (item.id)}
														{@const active = selectedIndex === item.flatIndex}
														<button
															data-palette-idx={item.flatIndex}
															type="button"
															onmouseenter={() => (selectedIndex = item.flatIndex)}
															onclick={(e) => runItem(item, e.ctrlKey || e.metaKey)}
															class="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-[13px] transition-colors {active
																? 'bg-surface-active text-ink'
																: 'text-ink/85 hover:bg-surface-hover'}"
														>
															<span class="flex min-w-0 items-center gap-1.5">
																<TargetLabel text={item.label} class="font-medium" />
																{#if item.subtitle}
																	<span class="truncate text-[11px] text-ink-muted">
																		/ {stripLabelPrefix(item.subtitle)}
																	</span>
																{/if}
															</span>

															{#if item.badge}
																<span
																	class="shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] tabular-nums {item.badgeTone ===
																	'danger'
																		? 'bg-status-error-bg/70 text-status-error'
																		: item.badgeTone === 'warn'
																			? 'bg-status-warn-bg/60 text-status-warn'
																			: 'text-ink-muted'}"
																>
																	{item.badge}
																</span>
															{/if}
														</button>
													{/each}
												</div>
											</div>
										{/each}
									{/if}
								</div>

								<!-- Right Notion preview card -->
								{#if showPreview}
									<div
										in:previewPaneTransition={{ duration: 180 }}
										out:previewPaneTransition={{ duration: 130 }}
										class="hidden min-h-0 overflow-y-auto p-3 pl-1 md:flex md:flex-col"
									>
										<div
											class="sidebar-scroll relative flex flex-1 flex-col overflow-y-auto rounded-md border border-line bg-surface p-3.5"
										>
											{#if activeItem?.href}
												<!-- Notion top-right floating action pill -->
												<div class="mb-2 flex items-center justify-end">
													<div
														class="inline-flex items-center overflow-hidden rounded border border-line bg-surface-elevated"
													>
														<Tooltip
															text={copied ? t('common.copied') : t('common.copyLink')}
															side="bottom"
														>
															{#snippet trigger({ props: tipProps })}
																<button
																	{...tipProps}
																	type="button"
																	onclick={copyActiveLink}
																	aria-label={t('common.copyLink')}
																	class="flex size-6 items-center justify-center text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
																>
																	{#if copied}
																		<Check class="size-3 text-status-ok" />
																	{:else}
																		<Link2 class="size-3" />
																	{/if}
																</button>
															{/snippet}
														</Tooltip>
														<span class="h-3.5 w-px bg-line-subtle" aria-hidden="true"></span>
														<Tooltip text={t('common.openInNewTab')} side="bottom">
															{#snippet trigger({ props: tipProps })}
																<a
																	{...tipProps}
																	href={activeItem.href}
																	target="_blank"
																	rel="noopener noreferrer"
																	aria-label={t('common.openInNewTab')}
																	class="flex size-6 items-center justify-center text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
																>
																	<ArrowTopRight class="size-3" />
																</a>
															{/snippet}
														</Tooltip>
													</div>
												</div>
											{/if}

											{#key activeItem?.id}
												<div class="flex min-w-0 flex-1 flex-col">
													{#if !activeItem}
														<div
															class="flex flex-1 items-center justify-center text-xs text-ink-muted"
														>
															{t('palette.selectPreview')}
														</div>
													{:else if activeItem.targetId}
														<ChartPreview targetId={activeItem.targetId} />
													{:else if activeItem.groupId}
														{@const subGroups = smokepingStore.sidebarGroups.filter(
															(g) =>
																g.navId !== 'chart' &&
																(g.id === activeItem.groupId ||
																	g.id.startsWith(`${activeItem.groupId}.`) ||
																	g.navId === activeItem.groupId)
														)}
														<div class="space-y-3">
															<div>
																<h3 class="text-sm font-semibold text-ink">
																	<TargetLabel text={activeItem.label} />
																</h3>
																<p class="mt-0.5 text-xs text-ink-muted">
																	{t('common.targetsCount', {
																		count: subGroups.reduce((sum, g) => sum + g.items.length, 0)
																	})}
																</p>
															</div>
															<div class="space-y-1">
																{#each subGroups
																	.flatMap((g) => g.items)
																	.slice(0, 12) as subItem (subItem.id)}
																	<a
																		href={subItem.targetId ? targetHref(subItem.targetId) : '/'}
																		onclick={() => (open = false)}
																		class="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs text-ink/85 transition-colors hover:bg-surface-hover hover:text-ink"
																	>
																		<TargetLabel text={subItem.label} class="min-w-0 flex-1" />
																		<span class="shrink-0 text-[11px] text-ink-muted">
																			{subItem.probe ?? ''}
																		</span>
																	</a>
																{/each}
															</div>
														</div>
													{:else if activeItem.chartId}
														{@const chartEntries =
															smokepingStore.summary?.charts[activeItem.chartId] ?? []}
														<div class="space-y-3">
															<div>
																<h3 class="text-sm font-semibold text-ink">{activeItem.label}</h3>
																{#if activeItem.subtitle}
																	<p class="mt-0.5 text-xs text-ink-muted">{activeItem.subtitle}</p>
																{/if}
															</div>
															<div class="space-y-1">
																{#each chartEntries as entry (`${entry.target}-${entry.source}`)}
																	{@const t = smokepingStore.targetById.get(entry.target)}
																	{@const s = smokepingStore.sourceById.get(entry.source)}
																	<a
																		href={targetHref(entry.target, { source: entry.source })}
																		onclick={() => (open = false)}
																		class="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs text-ink/85 transition-colors hover:bg-surface-hover hover:text-ink"
																	>
																		<TargetLabel
																			text={t?.menu ?? entry.target}
																			class="min-w-0 flex-1"
																		/>
																		<span class="shrink-0 text-[11px] text-ink-muted tabular-nums">
																			{s?.name ?? entry.source}
																		</span>
																	</a>
																{/each}
															</div>
														</div>
													{:else}
														<div class="flex flex-1 flex-col justify-center space-y-1.5 px-2">
															<h3 class="text-sm font-semibold text-ink">{activeItem.label}</h3>
															{#if activeItem.description}
																<p class="text-xs text-ink-secondary">{activeItem.description}</p>
															{/if}
															<p class="pt-2 text-[11px] text-ink-muted">
																{t('palette.pressEnter')}
															</p>
														</div>
													{/if}
												</div>
											{/key}
										</div>
									</div>
								{/if}
							</div>

							<!-- Bottom Notion hint footer -->
							<div
								class="hidden shrink-0 items-center justify-between border-t border-line-subtle px-3.5 py-1.5 text-[11px] text-ink-muted sm:flex"
							>
								<span>{t('palette.footerNewTab')}</span>
								<span>{t('palette.footerNav')}</span>
							</div>
						</div>
					</div>
				{/if}
			{/snippet}
		</BitsDialog.Content>
	</BitsDialog.Portal>
</BitsDialog.Root>
