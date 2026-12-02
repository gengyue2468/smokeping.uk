<script lang="ts">
	interface Props {
		class?: string;
	}

	let { class: className = 'size-3.5' }: Props = $props();
</script>

<!-- Notion Side Peek icon (outline box with filled right pane) -->
<svg viewBox="0 0 16 16" fill="none" class="{className} shrink-0" aria-hidden="true">
	<rect
		x="1.75"
		y="2.75"
		width="12.5"
		height="10.5"
		rx="1.75"
		stroke="currentColor"
		stroke-width="1.3"
	/>
	<rect
		x="8.25"
		y="4.25"
		width="4.5"
		height="7.5"
		rx="0.75"
		fill="currentColor"
		opacity="0.75"
	/>
</svg>
