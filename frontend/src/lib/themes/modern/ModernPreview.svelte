<script lang="ts">
	import { siteConfig } from '#lib';
	import { MODERN_PREVIEW_KPIS, MODERN_PREVIEW_PATHS } from '../preview-data.js';
</script>

<div
	aria-hidden="true"
	class="relative mb-3 h-40 w-full overflow-hidden rounded-xs border border-line bg-surface"
>
	<div
		class="pointer-events-none flex h-[320px] w-[200%] origin-top-left scale-50 bg-surface text-ink select-none"
	>
		<div
			class="flex w-[145px] shrink-0 flex-col border-r border-line-subtle bg-surface-secondary p-2 text-[10px]"
		>
			<div
				class="mb-2 flex items-center justify-between rounded border border-line bg-surface-tertiary/60 px-2 py-1 text-ink-muted"
			>
				<span>Search...</span>
				<span class="rounded-xs bg-surface-hover px-1 text-[9px]">Ctrl+K</span>
			</div>
			<div class="mb-2.5 flex items-center gap-1">
				<span class="rounded bg-surface-active px-1.5 py-0.5 font-medium text-ink">Home</span>
				{#each [0, 1, 2] as i (i)}
					<span class="size-4 rounded bg-surface-hover"></span>
				{/each}
			</div>
			<div class="space-y-1">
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

				<div
					class="grid grid-cols-4 divide-x divide-line-subtle rounded border border-line-subtle bg-surface-secondary/35 text-[9.5px]"
				>
					{#each MODERN_PREVIEW_KPIS as kpi (kpi.label)}
						<div class="px-2 py-1.5">
							<div class="text-[8px] text-ink-muted uppercase">{kpi.label}</div>
							<div class="mt-0.5 font-semibold text-ink">{kpi.value}</div>
						</div>
					{/each}
				</div>

				<div class="flex items-center gap-2 border-b border-line-subtle pb-1 text-[9.5px]">
					<span class="rounded bg-surface-active px-1.5 py-0.5 font-medium text-ink">
						Compare All
					</span>
					<span class="text-ink-muted">Shanghai</span>
					<span class="text-ink-muted">Singapore</span>
					<span class="text-ink-muted">Tokyo</span>
				</div>

				<div class="rounded border border-line-subtle bg-surface-secondary/25 p-2">
					<svg viewBox="0 0 240 82" class="h-[88px] w-full" preserveAspectRatio="none">
						{#each [24, 52] as y (y)}
							<line x1="0" y1={y} x2="240" y2={y} stroke="currentColor" stroke-opacity="0.08" />
						{/each}
						{#each MODERN_PREVIEW_PATHS as p (p.stroke)}
							<path
								d={p.d}
								fill="none"
								stroke={p.stroke}
								stroke-width={p.width}
								stroke-opacity={p.opacity}
							/>
						{/each}
					</svg>
				</div>
			</div>
		</div>
	</div>
</div>
