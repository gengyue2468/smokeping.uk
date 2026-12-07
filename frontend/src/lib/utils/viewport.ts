export function onceVisible(
	node: Element,
	onVisible: () => void,
	rootMargin = '240px 0px'
): { destroy: () => void } {
	if (typeof IntersectionObserver === 'undefined') {
		onVisible();
		return { destroy() {} };
	}

	const observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (entry.isIntersecting) {
					observer.disconnect();
					onVisible();
					break;
				}
			}
		},
		{ rootMargin }
	);

	observer.observe(node);

	return {
		destroy() {
			observer.disconnect();
		}
	};
}
