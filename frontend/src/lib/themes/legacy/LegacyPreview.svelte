<script lang="ts">
	import { LEGACY_PREVIEW_LEGEND, LEGACY_PREVIEW_LINES } from '../preview-data.js';
</script>

<div
	aria-hidden="true"
	class="relative mb-3 h-40 w-full overflow-hidden rounded-xs border border-[#b8b8b8] bg-[#eeeeee]"
>
	<div
		class="pointer-events-none flex h-[320px] w-[200%] origin-top-left scale-50 select-none"
		style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #222;"
	>
		<div class="flex w-[145px] shrink-0 flex-col bg-[#4c4c4c] text-[#ccc]">
			<div class="flex h-[34px] items-center border-b border-[#373737] px-2.5">
				<span class="text-[14px] font-extrabold tracking-tight text-[#f0f0f0]">smoke</span><span
					class="text-[9px] font-bold text-[#ff8c00]"
				>
					ping
				</span><span
					class="ml-0.5 text-[13px] font-black text-[#dcdcdc] italic"
					style="font-family: Georgia, serif;"
				>
					.UK
				</span>
			</div>
			<div class="p-2 text-[10px]">
				<div class="mb-2 rounded-[2px] bg-[#232323] px-2 py-1 text-[#888]">Filter...</div>
				<div class="space-y-0.5">
					<div class="px-1.5 py-0.5 font-bold">HOME</div>
					<div class="px-1.5 py-0.5">Charts</div>
					<div class="border border-[#4a4a4a] bg-[#232323]">
						<div class="px-1.5 py-0.5 text-[#67c2ef]">Servers</div>
						<div class="space-y-0.5 bg-[#343434] px-2 py-1 text-[9.5px]">
							<div class="text-[#67c2ef]">Asia &amp; Pacific</div>
							<div class="pl-2">ap-east-hkg</div>
							<div class="pl-2">ap-northeast-tyo</div>
							<div>Europe</div>
						</div>
					</div>
					<div class="px-1.5 py-0.5">Public DNS</div>
					<div class="px-1.5 py-0.5">Nameservers</div>
				</div>
			</div>
		</div>

		<div class="flex min-w-0 flex-1 flex-col bg-[#eeeeee]">
			<div
				class="flex h-[34px] items-center justify-between border-b border-[#afafaf]"
				style="background: linear-gradient(#f8f8f8, #eee);"
			>
				<div
					class="flex h-full w-[34px] items-center justify-center border-r border-[#afafaf] opacity-35"
				>
					<svg viewBox="0 0 28 24" fill="#000" class="h-3.5 w-4">
						{#each [1, 10, 19] as y (y)}
							<rect x="0" {y} width="28" height="4" />
						{/each}
					</svg>
				</div>
				<div class="px-2.5 text-[10px] text-[#555]">EN | 正體 | 简体</div>
			</div>

			<div class="flex-1 p-2.5">
				<div class="mb-1.5 text-[18px] leading-tight text-[#000]">ap-east-hkg-hkix</div>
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
						<svg viewBox="0 0 240 82" class="h-[88px] w-full bg-white" preserveAspectRatio="none">
							{#each [20, 44] as y (y)}
								<line
									x1="16"
									y1={y}
									x2="236"
									y2={y}
									stroke="#c32d2d"
									stroke-opacity="0.35"
									stroke-dasharray="1 2"
								/>
							{/each}
							<line x1="16" y1="68" x2="236" y2="68" stroke="#666" stroke-width="1" />
							<line x1="16" y1="8" x2="16" y2="68" stroke="#666" stroke-width="1" />
							{#each LEGACY_PREVIEW_LINES as line (line.stroke)}
								<polyline
									fill="none"
									stroke={line.stroke}
									stroke-width={line.width}
									points={line.points}
								/>
							{/each}
						</svg>
						<div
							class="mt-1 space-y-0.5 text-[9px] text-[#111]"
							style="font-family: 'Courier New', monospace;"
						>
							{#each LEGACY_PREVIEW_LEGEND as row (row.label)}
								<div class="flex justify-between">
									<span class="inline-flex items-center gap-1">
										<span
											class="inline-block size-2 border border-black"
											style="background: {row.color};"
										></span>{row.label}
									</span>
									<span>{row.stats}</span>
								</div>
							{/each}
						</div>
					</div>
				</div>
			</div>
		</div>
	</div>
</div>
