<script lang="ts">
	interface Props {
		orientation?: 'horizontal' | 'vertical';
		class?: string;
	}

	let { orientation = 'horizontal', class: className = '' }: Props = $props();
</script>

<span
	role="separator"
	aria-orientation={orientation}
	class="block shrink-0 bg-line-subtle {orientation === 'vertical'
		? 'h-3.5 w-px'
		: 'h-px w-full'} {className}"
></span>
