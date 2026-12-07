<script lang="ts">
	import type { Component } from 'svelte';
	import { Dialog as BitsDialog } from 'bits-ui';
	import { THEME_LIST } from '#lib/themes/index.js';
	import { fadeTransition as fadeBackdrop, scaleFadeTransition } from '#lib/utils/ui.js';
	import { preferences, siteConfig, t, type UiTheme } from '#lib';

	let selected = $state<UiTheme>(siteConfig.defaults.uiTheme);
	let previews = $state<Partial<Record<UiTheme, Component>>>({});

	const open = $derived(!preferences.uiThemeChosen);

	$effect(() => {
		if (!open) return;
		for (const item of THEME_LIST) {
			if (previews[item.id]) continue;
			void item.loadPreview().then((comp) => {
				previews = { ...previews, [item.id]: comp };
			});
		}
	});

	function dialogTransition(node: Element) {
		return scaleFadeTransition(node, { duration: 180, y: 6, scale: 0.97 });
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

							<div
								role="radiogroup"
								aria-label={t('themePicker.title')}
								class="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
							>
								{#each THEME_LIST as item (item.id)}
									{@const Preview = previews[item.id]}
									<button
										type="button"
										role="radio"
										aria-checked={selected === item.id}
										onclick={() => (selected = item.id)}
										class="group flex cursor-pointer flex-col rounded-md border p-2.5 text-left transition-colors outline-none {selected ===
										item.id
											? 'border-accent bg-accent-soft/20 ring-1 ring-accent'
											: 'border-line bg-surface hover:border-line-strong'}"
									>
										{#if Preview}
											<Preview />
										{:else}
											<div
												aria-hidden="true"
												class="mb-3 h-40 w-full rounded-xs border border-line bg-surface-secondary/50"
											></div>
										{/if}

										<div class="flex items-center gap-2 px-0.5">
											<span
												class="flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors {selected ===
												item.id
													? 'border-accent'
													: 'border-line-strong group-hover:border-ink-muted'}"
											>
												{#if selected === item.id}
													<span class="size-2 rounded-full bg-accent"></span>
												{/if}
											</span>
											<span class="text-xs font-medium text-ink">{t(item.labelKey)}</span>
										</div>
									</button>
								{/each}
							</div>

							<div class="mt-5 flex justify-center">
								<button
									type="button"
									onclick={handleConfirm}
									class="inline-flex h-8 min-w-28 cursor-pointer items-center justify-center rounded-md bg-accent px-5 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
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
