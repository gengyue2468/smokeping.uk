<script lang="ts">
	import ModernHome from '#lib/themes/modern/ModernHome.svelte';
	import { uiThemeLoader } from '#lib';

	const isModern = $derived(uiThemeLoader.bundle?.id === 'modern');
	const LazyHome = $derived(isModern ? null : uiThemeLoader.getView('Home'));

	$effect(() => {
		const themeId = uiThemeLoader.bundle?.id;
		if (themeId && themeId !== 'modern') {
			void uiThemeLoader.ensureView('Home', themeId);
		}
	});
</script>

{#if isModern}
	<ModernHome />
{:else if LazyHome}
	<LazyHome />
{/if}
