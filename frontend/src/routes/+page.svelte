<script lang="ts">
	import { uiThemeLoader } from '#lib';

	const Home = $derived(uiThemeLoader.getView('Home'));

	$effect(() => {
		const themeId = uiThemeLoader.bundle?.id;
		if (themeId) void uiThemeLoader.ensureView('Home', themeId);
	});
</script>

{#if Home}
	<Home />
{/if}
