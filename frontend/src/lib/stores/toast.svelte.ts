export type ToastTone = 'info' | 'success' | 'error';

export interface ToastItem {
	id: number;
	message: string;
	tone: ToastTone;
}

export class ToastStore {
	items = $state<ToastItem[]>([]);
	private nextId = 1;
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	private timers = new Map<number, ReturnType<typeof setTimeout>>();

	show(message: string, tone: ToastTone = 'info', duration = 2400) {
		const id = this.nextId++;
		this.items = [...this.items.slice(-3), { id, message, tone }];

		if (duration > 0) {
			const timer = setTimeout(() => {
				this.dismiss(id);
			}, duration);
			this.timers.set(id, timer);
		}

		return id;
	}

	info(message: string, duration?: number) {
		return this.show(message, 'info', duration);
	}

	success(message: string, duration?: number) {
		return this.show(message, 'success', duration);
	}

	error(message: string, duration = 3600) {
		return this.show(message, 'error', duration);
	}

	dismiss(id: number) {
		const timer = this.timers.get(id);
		if (timer) {
			clearTimeout(timer);
			this.timers.delete(id);
		}
		this.items = this.items.filter((item) => item.id !== id);
	}

	clear() {
		for (const timer of this.timers.values()) {
			clearTimeout(timer);
		}
		this.timers.clear();
		this.items = [];
	}
}

export const toast = new ToastStore();
