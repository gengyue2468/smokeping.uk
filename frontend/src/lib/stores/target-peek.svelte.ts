import { createSidePeek } from './peek.svelte.js';

export interface TargetPeekPayload {
	targetId: string;
	initialSource: string | null;
}

const base = createSidePeek<TargetPeekPayload>();

export const sidePeek = {
	get open() {
		return base.open;
	},
	set open(value: boolean) {
		base.open = value;
	},
	get payload() {
		return base.payload;
	},
	get targetId() {
		return base.payload?.targetId ?? null;
	},
	get initialSource() {
		return base.payload?.initialSource ?? null;
	},
	openTarget(targetId: string, source: string | null = null) {
		base.openWith({ targetId, initialSource: source });
	},
	close() {
		base.close();
	}
};
