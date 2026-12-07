<script lang="ts">
	import { uiThemeLoader } from '#lib';

	const Home = $derived(uiThemeLoader.bundle?.Home ?? null);
</script>

{#if Home}
	<Home />
{/if}
