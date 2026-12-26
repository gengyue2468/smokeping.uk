<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Column {
		label: string;
		align?: 'left' | 'right';
		sticky?: boolean;
	}

	interface Props {
		columns: Column[];
		children: Snippet;
		label?: string;
	}

	let { columns, children, label }: Props = $props();
</script>

<div class="table-wrap">
	<table class="data-table" aria-label={label}>
		<thead>
			<tr>
				{#each columns as column, index (`${index}-${column.label}`)}
					<th scope="col" class:is-right={column.align === 'right'} class:is-sticky={column.sticky}>
						{column.label}
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{@render children()}
		</tbody>
	</table>
</div>
