<script lang="ts">
	const buildLabel = new Intl.DateTimeFormat('en-US', {
		timeZone: 'Asia/Hong_Kong',
		year: 'numeric',
		month: 'short',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hour12: false
	}).format(new Date(__BUILD_TIME__));
</script>

<footer class="status-bar l-status">
	<time datetime={__BUILD_TIME__}>Site built {buildLabel} HKT</time>
	<span>
		Made by <a href="https://www.gengyue.dev" target="_blank" rel="noopener noreferrer">gengyue</a>
	</span>
</footer>
