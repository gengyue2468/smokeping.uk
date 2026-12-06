<script lang="ts">
	import { getThemeBundle } from '#lib/themes/index.js';
	import { preferences } from '#lib';

	const Home = $derived(getThemeBundle(preferences.uiTheme).Home);
</script>

<Home />
