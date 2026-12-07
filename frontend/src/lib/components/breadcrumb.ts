import { stripLabelPrefix, type NavIconKind } from '../config/index.js';

export interface BreadcrumbRootChild {
	id: string;
	label: string;
	href: string;
	active?: boolean;
	chartId?: string;
}

export interface BreadcrumbRootItem {
	id: string;
	label: string;
	href: string;
	icon: NavIconKind;
	active?: boolean;
	children?: BreadcrumbRootChild[];
}

export interface BreadcrumbRoot {
	label: string;
	href: string;
	faviconSrc: string;
	onNavigateHome?: () => void;
	items: BreadcrumbRootItem[];
}

export interface BreadcrumbSibling {
	id: string;
	label: string;
	href: string;
	active: boolean;
	chartId?: string;
}

export interface BreadcrumbCrumb {
	label: string;
	href?: string;
	chartId?: string;
	siblings: BreadcrumbSibling[];
}

export function filterSiblings(siblings: BreadcrumbSibling[], q: string): BreadcrumbSibling[] {
	const term = q.trim().toLowerCase();
	if (!term) return siblings;
	return siblings.filter((s) => {
		const plain = stripLabelPrefix(s.label).toLowerCase();
		return (
			plain.includes(term) ||
			s.label.toLowerCase().includes(term) ||
			s.id.toLowerCase().includes(term)
		);
	});
}
