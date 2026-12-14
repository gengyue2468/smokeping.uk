export class SidePeekStore<T = string> {
	open = $state(false);
	payload = $state<T | null>(null);

	openWith(payload: T) {
		this.payload = payload;
		this.open = true;
	}

	close() {
		this.open = false;
	}
}

export function createSidePeek<T = string>() {
	return new SidePeekStore<T>();
}

export const sidePeek = createSidePeek<string>();
