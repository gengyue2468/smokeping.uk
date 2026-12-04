<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { targetHref, targetIdFromPathParam } from '#lib';

	$effect(() => {
		const groupId = targetIdFromPathParam(page.params.group ?? '');
		const source = page.url.searchParams.get('source');
		void goto(groupId ? targetHref(groupId, { source }) : '/', { replace: true });
	});
</script>
