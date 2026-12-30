<script lang="ts">
	import { getCurrentYear, t } from '#lib';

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
	const buildTime = `${buildLabel} HKT`;
	const year = getCurrentYear();
	const hostedParts = $derived(t('footer.hostedBy').split('{host}'));
</script>

<footer class="footer">
	<span class="footer__year">{t('footer.copyright', { year })}</span>
	<span class="footer__build">
		<time datetime={__BUILD_TIME__}>{t('footer.buildTime', { time: buildTime })}</time>
	</span>
	<span class="footer__host">
		{hostedParts[0] ?? ''}<a
			href="https://www.gengyue.dev"
			target="_blank"
			rel="noopener noreferrer"
		>
			gengyue
		</a>{hostedParts[1] ?? ''}
	</span>
</footer>
