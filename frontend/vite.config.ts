import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), '');
	const proxyTarget = (
		process.env.SMOKEPING_API_PROXY_TARGET ||
		env.SMOKEPING_API_PROXY_TARGET ||
		'http://127.0.0.1:9108/api'
	).replace(/\/+$/, '');
	const apiProxy = {
		'/api': {
			target: proxyTarget,
			changeOrigin: true,
			rewrite: (path: string) => path.replace(/^\/api/, '')
		}
	};

	return {
		server: {
			proxy: apiProxy
		},
		preview: {
			proxy: apiProxy
		},
		plugins: [
			tailwindcss(),
			sveltekit({
				compilerOptions: {
					// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				adapter: adapter({
					fallback: 'index.html'
				})
			})
		]
	};
});
