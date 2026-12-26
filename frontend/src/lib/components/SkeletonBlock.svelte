<script lang="ts">
	interface Props {
		width?: string;
		height?: string;
		class?: string;
	}

	let { width = '100%', height = '1rem', class: className = '' }: Props = $props();
</script>

<span class="skeleton {className}" style:width style:height aria-hidden="true"></span>
