<script lang="ts">
	import type { TransitionConfig } from 'svelte/transition';
	import { Dialog as BitsDialog } from 'bits-ui';
	import { preferences, siteConfig, t, type UiTheme } from '#lib';

	let selected = $state<UiTheme>('modern');

	const open = $derived(!preferences.uiThemeChosen);

	function easeOutExpo(tVal: number): number {
		return tVal === 1 ? 1 : 1 - Math.pow(2, -10 * tVal);
	}

	function fadeBackdrop(_node: Element): TransitionConfig {
		return {
			duration: 160,
			easing: easeOutExpo,
			css: (tVal) => `opacity: ${tVal};`
		};
	}

	function dialogTransition(_node: Element): TransitionConfig {
		return {
			duration: 180,
			easing: easeOutExpo,
			css: (tVal) =>
				`opacity: ${tVal}; transform: translateY(${(1 - tVal) * 6}px) scale(${0.97 + 0.03 * tVal});`
		};
	}

	function handleConfirm() {
		preferences.confirmUiTheme(selected);
	}

	function handleOpenChange(next: boolean) {
		if (!next && !preferences.uiThemeChosen) {
			preferences.confirmUiTheme(selected);
		}
	}
</script>

<BitsDialog.Root {open} onOpenChange={handleOpenChange}>
	<BitsDialog.Portal>
		<BitsDialog.Overlay forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						transition:fadeBackdrop
						class="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px]"
					></div>
				{/if}
			{/snippet}
		</BitsDialog.Overlay>

		<BitsDialog.Content forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						class="fixed top-1/2 left-1/2 z-[75] w-[calc(100vw-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 outline-none"
					>
						<div
							transition:dialogTransition
							class="rounded-lg border border-line bg-surface-elevated p-5 text-ink"
							style="box-shadow: var(--shadow-modal);"
						>
							<div class="mb-4 text-center">
								<BitsDialog.Title class="text-sm font-semibold tracking-tight text-ink">
									{t('themePicker.title')}
								</BitsDialog.Title>
								<BitsDialog.Description class="mt-1 text-xs text-ink-muted">
									{t('themePicker.subtitle')}
								</BitsDialog.Description>
							</div>

							<!-- 2-column comparison: Left Legacy, Right Modern -->
							<div
								role="radiogroup"
								aria-label={t('themePicker.title')}
								class="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
							>
								<!-- Left: Legacy (real scaled-down SmokePing 2.8 + RRDtool UI) -->
								<button
									type="button"
									role="radio"
									aria-checked={selected === 'legacy'}
									onclick={() => (selected = 'legacy')}
									class="group flex cursor-pointer flex-col rounded-md border p-2.5 text-left transition-colors outline-none {selected ===
									'legacy'
										? 'border-accent bg-accent-soft/20 ring-1 ring-accent'
										: 'border-line bg-surface hover:border-line-strong'}"
								>
									<!-- Real scaled-down SmokePing 2.8 UI -->
									<div
										aria-hidden="true"
										class="relative mb-3 h-40 w-full overflow-hidden rounded-xs border border-[#b8b8b8] bg-[#eeeeee]"
									>
										<div
											class="pointer-events-none flex h-[320px] w-[200%] origin-top-left scale-50 select-none"
											style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #222;"
										>
											<!-- Real #4c4c4c SmokePing sidebar -->
											<div class="flex w-[145px] shrink-0 flex-col bg-[#4c4c4c] text-[#ccc]">
												<div class="flex h-[34px] items-center border-b border-[#373737] px-2.5">
													<span class="text-[14px] font-extrabold tracking-tight text-[#f0f0f0]">
														smoke
													</span><span class="text-[9px] font-bold text-[#ff8c00]">ping</span><span
														class="ml-0.5 text-[13px] font-black text-[#dcdcdc] italic"
														style="font-family: Georgia, serif;"
													>
														.UK
													</span>
												</div>
												<div class="p-2">
													<div
														class="mb-2 rounded-[2px] bg-[#232323] px-2 py-1 text-[10px] text-[#888]"
													>
														Filter...
													</div>
													<div class="space-y-0.5 text-[10px]">
														<div class="px-1.5 py-0.5 font-bold text-[#ccc]">HOME</div>
														<div class="px-1.5 py-0.5 text-[#ccc]">Charts</div>
														<div class="border border-[#4a4a4a] bg-[#232323]">
															<div class="px-1.5 py-0.5 text-[#67c2ef]">Servers</div>
															<div class="space-y-0.5 bg-[#343434] px-2 py-1 text-[9.5px]">
																<div class="text-[#67c2ef]">Asia &amp; Pacific</div>
																<div class="pl-2 text-[#ccc]">ap-east-hkg</div>
																<div class="pl-2 text-[#ccc]">ap-northeast-tyo</div>
																<div class="text-[#ccc]">Europe</div>
															</div>
														</div>
														<div class="px-1.5 py-0.5 text-[#ccc]">Public DNS</div>
														<div class="px-1.5 py-0.5 text-[#ccc]">Nameservers</div>
													</div>
												</div>
											</div>

											<!-- Real SmokePing navbar + RRDtool panel -->
											<div class="flex min-w-0 flex-1 flex-col bg-[#eeeeee]">
												<div
													class="flex h-[34px] items-center justify-between border-b border-[#afafaf]"
													style="background: linear-gradient(#f8f8f8, #eee);"
												>
													<div
														class="flex h-full w-[34px] items-center justify-center border-r border-[#afafaf] opacity-35"
													>
														<svg viewBox="0 0 28 24" fill="#000" class="h-3.5 w-4">
															<rect x="0" y="1" width="28" height="4" />
															<rect x="0" y="10" width="28" height="4" />
															<rect x="0" y="19" width="28" height="4" />
														</svg>
													</div>
													<div class="px-2.5 text-[10px] text-[#555]">EN | 正體 | 简体</div>
												</div>

												<div class="flex-1 p-2.5">
													<div class="mb-1.5 text-[18px] leading-tight font-normal text-[#000]">
														ap-east-hkg-hkix
													</div>
													<div class="border border-[#d4d4d4] bg-white p-1.5 shadow-xs">
														<div
															class="border-t-2 border-l-2 border-white bg-[#f3f3f3] p-1.5"
															style="border-right: 2px solid #9a9a9a; border-bottom: 2px solid #9a9a9a; filter: blur(0.35px);"
														>
															<div
																class="mb-1 text-center text-[10px] font-bold text-[#111]"
																style="font-family: 'Courier New', monospace;"
															>
																Last 3 Hours (3h)
															</div>
															<svg
																viewBox="0 0 240 82"
																class="h-[88px] w-full bg-white"
																preserveAspectRatio="none"
															>
																<line
																	x1="16"
																	y1="20"
																	x2="236"
																	y2="20"
																	stroke="#c32d2d"
																	stroke-opacity="0.35"
																	stroke-dasharray="1 2"
																/>
																<line
																	x1="16"
																	y1="44"
																	x2="236"
																	y2="44"
																	stroke="#c32d2d"
																	stroke-opacity="0.35"
																	stroke-dasharray="1 2"
																/>
																<line
																	x1="16"
																	y1="68"
																	x2="236"
																	y2="68"
																	stroke="#666"
																	stroke-width="1"
																/>
																<line
																	x1="16"
																	y1="8"
																	x2="16"
																	y2="68"
																	stroke="#666"
																	stroke-width="1"
																/>
																<polyline
																	fill="none"
																	stroke="#16a34a"
																	stroke-width="1.6"
																	points="16,28 48,28 48,22 86,22 86,27 132,27 132,20 174,20 174,25 232,25"
																/>
																<polyline
																	fill="none"
																	stroke="#8b5cf6"
																	stroke-width="1.5"
																	points="16,38 60,38 60,34 110,34 110,40 165,40 165,36 232,36"
																/>
																<polyline
																	fill="none"
																	stroke="#2563eb"
																	stroke-width="1.5"
																	points="16,54 55,54 55,51 120,51 120,55 180,55 180,52 232,52"
																/>
															</svg>
															<div
																class="mt-1 space-y-0.5 text-[9px] text-[#111]"
																style="font-family: 'Courier New', monospace;"
															>
																<div class="flex justify-between">
																	<span class="inline-flex items-center gap-1">
																		<span
																			class="inline-block size-2 border border-black bg-[#16a34a]"
																		></span>Median RTT / Singapore
																	</span>
																	<span>37.4 ms av md &nbsp; 0.0 % av ls</span>
																</div>
																<div class="flex justify-between">
																	<span class="inline-flex items-center gap-1">
																		<span
																			class="inline-block size-2 border border-black bg-[#2563eb]"
																		></span>Median RTT / Shanghai
																	</span>
																	<span>18.2 ms av md &nbsp; 0.0 % av ls</span>
																</div>
															</div>
														</div>
													</div>
												</div>
											</div>
										</div>
									</div>

									<!-- Radio dot + label -->
									<div class="flex items-center gap-2 px-0.5">
										<span
											class="flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors {selected ===
											'legacy'
												? 'border-accent'
												: 'border-line-strong group-hover:border-ink-muted'}"
										>
											{#if selected === 'legacy'}
												<span class="size-2 rounded-full bg-accent"></span>
											{/if}
										</span>
										<span class="text-xs font-medium text-ink">{t('layout.uiLegacy')}</span>
									</div>
								</button>

								<!-- Right: Modern (real scaled-down Notion-style workspace UI) -->
								<button
									type="button"
									role="radio"
									aria-checked={selected === 'modern'}
									onclick={() => (selected = 'modern')}
									class="group flex cursor-pointer flex-col rounded-md border p-2.5 text-left transition-colors outline-none {selected ===
									'modern'
										? 'border-accent bg-accent-soft/20 ring-1 ring-accent'
										: 'border-line bg-surface hover:border-line-strong'}"
								>
									<!-- Real scaled-down Modern UI -->
									<div
										aria-hidden="true"
										class="relative mb-3 h-40 w-full overflow-hidden rounded-xs border border-line bg-surface"
									>
										<div
											class="pointer-events-none flex h-[320px] w-[200%] origin-top-left scale-50 bg-surface text-ink select-none"
										>
											<!-- Real Modern sidebar -->
											<div
												class="flex w-[145px] shrink-0 flex-col border-r border-line-subtle bg-surface-secondary p-2"
											>
												<div
													class="mb-2 flex items-center justify-between rounded border border-line bg-surface-tertiary/60 px-2 py-1 text-[10px] text-ink-muted"
												>
													<span>Search...</span>
													<span class="rounded-xs bg-surface-hover px-1 text-[9px]">Ctrl+K</span>
												</div>
												<div class="mb-2.5 flex items-center gap-1">
													<span
														class="rounded bg-surface-active px-1.5 py-0.5 text-[10px] font-medium text-ink"
													>
														Home
													</span>
													<span class="size-4 rounded bg-surface-hover"></span>
													<span class="size-4 rounded bg-surface-hover"></span>
													<span class="size-4 rounded bg-surface-hover"></span>
												</div>
												<div class="space-y-1 text-[10px]">
													<div class="px-1 text-[9px] text-ink-muted">Servers</div>
													<div class="rounded bg-surface-active px-1.5 py-0.5 font-medium text-ink">
														ap-east-hkg-hkix
													</div>
													<div class="px-1.5 py-0.5 text-ink-secondary">ap-northeast-tyo</div>
													<div class="px-1.5 py-0.5 text-ink-secondary">ap-southeast-sin</div>
													<div class="mt-2 px-1 text-[9px] text-ink-muted">Public DNS</div>
													<div class="px-1.5 py-0.5 text-ink-secondary">Cloudflare 1.1.1.1</div>
													<div class="px-1.5 py-0.5 text-ink-secondary">Google 8.8.8.8</div>
												</div>
											</div>

											<!-- Real Modern header + KPI strip + smooth chart -->
											<div class="flex min-w-0 flex-1 flex-col bg-surface">
												<div
													class="flex h-[30px] items-center justify-between border-b border-line-subtle px-3 text-[10px]"
												>
													<div class="flex items-center gap-1.5">
														<span class="font-semibold text-ink">{siteConfig.title}</span>
														<span class="text-ink-muted">/</span>
														<span class="text-ink-secondary">Servers</span>
														<span class="text-ink-muted">/</span>
														<span class="font-medium text-ink">ap-east-hkg-hkix</span>
													</div>
													<span class="text-ink-muted">⋯</span>
												</div>

												<div class="flex-1 space-y-2.5 p-3">
													<div class="flex items-baseline justify-between">
														<span class="text-[14px] font-semibold text-ink">ap-east-hkg-hkix</span>
														<span class="text-[9.5px] text-ink-muted">FPing6</span>
													</div>

													<!-- Real 4-col KPI strip -->
													<div
														class="grid grid-cols-4 divide-x divide-line-subtle rounded border border-line-subtle bg-surface-secondary/35 text-[9.5px]"
													>
														<div class="px-2 py-1.5">
															<div class="text-[8px] text-ink-muted uppercase">Last</div>
															<div class="mt-0.5 font-semibold text-ink">36.8 ms</div>
														</div>
														<div class="px-2 py-1.5">
															<div class="text-[8px] text-ink-muted uppercase">Average</div>
															<div class="mt-0.5 font-semibold text-ink">37.4 ms</div>
														</div>
														<div class="px-2 py-1.5">
															<div class="text-[8px] text-ink-muted uppercase">P95</div>
															<div class="mt-0.5 font-semibold text-ink">42.1 ms</div>
														</div>
														<div class="px-2 py-1.5">
															<div class="text-[8px] text-ink-muted uppercase">Avg Loss</div>
															<div class="mt-0.5 font-semibold text-ink">0%</div>
														</div>
													</div>

													<!-- Real probe tabs + smooth chart -->
													<div
														class="flex items-center gap-2 border-b border-line-subtle pb-1 text-[9.5px]"
													>
														<span
															class="rounded bg-surface-active px-1.5 py-0.5 font-medium text-ink"
														>
															Compare All
														</span>
														<span class="text-ink-muted">Shanghai</span>
														<span class="text-ink-muted">Singapore</span>
														<span class="text-ink-muted">Tokyo</span>
													</div>

													<div
														class="rounded border border-line-subtle bg-surface-secondary/25 p-2"
													>
														<svg
															viewBox="0 0 240 82"
															class="h-[88px] w-full"
															preserveAspectRatio="none"
														>
															<line
																x1="0"
																y1="24"
																x2="240"
																y2="24"
																stroke="currentColor"
																stroke-opacity="0.08"
															/>
															<line
																x1="0"
																y1="52"
																x2="240"
																y2="52"
																stroke="currentColor"
																stroke-opacity="0.08"
															/>
															<path
																d="M0,48 Q30,36 60,42 T120,28 T180,34 T240,30"
																fill="none"
																stroke="#2383e2"
																stroke-width="2"
															/>
															<path
																d="M0,62 Q35,56 70,58 T140,52 T210,55 T240,53"
																fill="none"
																stroke="#10b981"
																stroke-width="1.8"
															/>
															<path
																d="M0,34 Q40,26 80,30 T160,22 T240,26"
																fill="none"
																stroke="#8b5cf6"
																stroke-width="1.6"
																stroke-opacity="0.85"
															/>
														</svg>
													</div>
												</div>
											</div>
										</div>
									</div>

									<!-- Radio dot + label -->
									<div class="flex items-center gap-2 px-0.5">
										<span
											class="flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors {selected ===
											'modern'
												? 'border-accent'
												: 'border-line-strong group-hover:border-ink-muted'}"
										>
											{#if selected === 'modern'}
												<span class="size-2 rounded-full bg-accent"></span>
											{/if}
										</span>
										<span class="text-xs font-medium text-ink">{t('layout.uiModern')}</span>
									</div>
								</button>
							</div>

							<!-- Centered confirm button -->
							<div class="mt-5 flex justify-center">
								<button
									type="button"
									onclick={handleConfirm}
									class="inline-flex h-8 min-w-28 cursor-pointer items-center justify-center rounded bg-accent px-6 text-xs font-medium text-white transition-colors hover:bg-accent-hover active:scale-[0.98]"
								>
									{t('themePicker.confirm')}
								</button>
							</div>
						</div>
					</div>
				{/if}
			{/snippet}
		</BitsDialog.Content>
	</BitsDialog.Portal>
</BitsDialog.Root>
