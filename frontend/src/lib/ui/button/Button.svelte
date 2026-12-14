<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	export type ButtonVariant =
		| 'default'
		| 'secondary'
		| 'outline'
		| 'ghost'
		| 'accent'
		| 'destructive';
	export type ButtonSize = 'xs' | 'sm' | 'md' | 'icon' | 'icon-sm';

	type BaseProps = {
		variant?: ButtonVariant;
		size?: ButtonSize;
		class?: string;
		children?: Snippet;
	};

	type Props = BaseProps &
		(
			| ({ href: string } & Omit<HTMLAnchorAttributes, 'class'>)
			| ({ href?: undefined } & Omit<HTMLButtonAttributes, 'class'>)
		);

	let {
		variant = 'outline',
		size = 'sm',
		href,
		class: className = '',
		children,
		...rest
	}: Props = $props();

	const VARIANT_CLASSES: Record<ButtonVariant, string> = {
		default: 'bg-ink text-ink-inverse hover:opacity-90',
		secondary: 'bg-surface-secondary text-ink hover:bg-surface-hover',
		outline:
			'border border-line bg-surface-elevated text-ink shadow-xs hover:border-line-strong hover:bg-surface-hover',
		ghost: 'text-ink-secondary hover:bg-surface-hover hover:text-ink',
		accent: 'bg-accent text-white hover:bg-accent-hover',
		destructive: 'bg-status-error-bg text-status-error hover:opacity-90'
	};

	const SIZE_CLASSES: Record<ButtonSize, string> = {
		xs: 'h-6 px-2 text-[11px] gap-1',
		sm: 'h-7 px-2.5 text-xs gap-1.5',
		md: 'h-8 px-3 text-xs gap-1.5',
		icon: 'size-7 p-0',
		'icon-sm': 'size-6 p-0'
	};

	const classes = $derived(
		`inline-flex shrink-0 items-center justify-center rounded font-medium whitespace-nowrap transition-colors active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`
	);
</script>

{#if href !== undefined}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
	<a {href} {...rest as HTMLAnchorAttributes} class={classes}>
		{@render children?.()}
	</a>
{:else}
	<button
		type={(rest as HTMLButtonAttributes).type ?? 'button'}
		{...rest as HTMLButtonAttributes}
		class={classes}
	>
		{@render children?.()}
	</button>
{/if}
