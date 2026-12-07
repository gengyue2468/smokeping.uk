import { t } from '../stores/i18n.svelte.js';
import { toast } from '../stores/toast.svelte.js';

export class CopyState {
	copied = $state(false);
	private timer: ReturnType<typeof setTimeout> | null = null;

	async copy(text: string, message = t('toast.linkCopied')) {
		try {
			await navigator.clipboard.writeText(text);
			this.copied = true;
			toast.success(message);
			if (this.timer) clearTimeout(this.timer);
			this.timer = setTimeout(() => {
				this.copied = false;
				this.timer = null;
			}, 1500);
		} catch {
			toast.error(t('toast.copyFailed'));
		}
	}
}
