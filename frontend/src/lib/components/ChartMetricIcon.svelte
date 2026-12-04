<script lang="ts">
	interface Props {
		chartId: string;
		class?: string;
	}

	let { chartId, class: className = 'size-3.5' }: Props = $props();
</script>

{#if chartId === 'loss'}
	<!-- Packet loss: alert triangle -->
	<svg
		viewBox="0 0 16 16"
		fill="none"
		stroke="currentColor"
		stroke-width="1.5"
		stroke-linecap="round"
		stroke-linejoin="round"
		class="{className} shrink-0 text-ink-muted"
		aria-hidden="true"
	>
		<path d="M7.14 2.58a1 1 0 0 1 1.72 0l5.42 9.4A1 1 0 0 1 13.42 13.5H2.58a1 1 0 0 1-.86-1.52z" />
		<path d="M8 6.25v3" />
		<circle cx="8" cy="11.25" r="0.6" fill="currentColor" stroke="none" />
	</svg>
{:else if chartId === 'max'}
	<!-- Max RTT: upward spike / peak -->
	<svg
		viewBox="0 0 16 16"
		fill="none"
		stroke="currentColor"
		stroke-width="1.5"
		stroke-linecap="round"
		stroke-linejoin="round"
		class="{className} shrink-0 text-ink-muted"
		aria-hidden="true"
	>
		<path d="M2 12.5h12" />
		<path d="M3 10.5 6.5 7l2.5 2L13 3.5" />
		<path d="M10.25 3.5H13v2.75" />
	</svg>
{:else if chartId === 'median'}
	<!-- Median RTT: latency gauge / clock -->
	<svg
		viewBox="0 0 16 16"
		fill="none"
		stroke="currentColor"
		stroke-width="1.5"
		stroke-linecap="round"
		stroke-linejoin="round"
		class="{className} shrink-0 text-ink-muted"
		aria-hidden="true"
	>
		<circle cx="8" cy="8.5" r="5.5" />
		<path d="M8 5.5v3l2 1.25" />
		<path d="M6.25 1.75h3.5" />
	</svg>
{:else}
	<!-- Standard Deviation: jitter waveform -->
	<svg
		viewBox="0 0 16 16"
		fill="none"
		stroke="currentColor"
		stroke-width="1.5"
		stroke-linecap="round"
		stroke-linejoin="round"
		class="{className} shrink-0 text-ink-muted"
		aria-hidden="true"
	>
		<path d="M1.5 8h2.25L5.5 3.5l2.5 9L10.25 5l1.5 3h2.75" />
	</svg>
{/if}
