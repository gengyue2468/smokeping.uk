import { toast } from '../stores/toast.svelte.js';

export interface CopyStateOptions {
	resetDelay?: number;
	successMessage?: string;
	errorMessage?: string;
	notify?: boolean;
}

/** Tracks a short-lived "copied" state for copy buttons and popovers. */
export class CopyState {
	copied = $state(false);
	private timer: ReturnType<typeof setTimeout> | null = null;
	private options: Required<CopyStateOptions>;

	constructor(options: CopyStateOptions = {}) {
		this.options = {
			resetDelay: options.resetDelay ?? 1500,
			successMessage: options.successMessage ?? 'Copied to clipboard',
			errorMessage: options.errorMessage ?? 'Failed to copy',
			notify: options.notify ?? true
		};
	}

	async copy(text: string, message?: string, errorMessage?: string) {
		try {
			await navigator.clipboard.writeText(text);
			this.copied = true;
			if (this.options.notify) {
				toast.success(message ?? this.options.successMessage);
			}
			if (this.timer) clearTimeout(this.timer);
			this.timer = setTimeout(() => {
				this.copied = false;
				this.timer = null;
			}, this.options.resetDelay);
			return true;
		} catch {
			if (this.options.notify) {
				toast.error(errorMessage ?? this.options.errorMessage);
			}
			return false;
		}
	}

	destroy() {
		if (this.timer) clearTimeout(this.timer);
		this.timer = null;
	}
}
