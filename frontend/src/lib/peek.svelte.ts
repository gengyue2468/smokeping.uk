class SidePeekStore {
	open = $state(false);
	targetId = $state<string | null>(null);
	initialSource = $state<string | null>(null);

	openTarget(targetId: string, source: string | null = null) {
		this.targetId = targetId;
		this.initialSource = source;
		this.open = true;
	}

	close() {
		this.open = false;
	}
}

export const sidePeek = new SidePeekStore();
