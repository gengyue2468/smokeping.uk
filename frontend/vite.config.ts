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
		define: {
			__BUILD_TIME__: JSON.stringify(new Date().toISOString())
		},
		css: {
			preprocessorOptions: {
				scss: {
					paths: { relative: false },
					silenceDeprecations: [
						'import',
						'global-builtin',
						'mixed-decls',
						'color-functions',
						'legacy-js-api',
						'if-function'
					]
				}
			}
		},
		server: {
			proxy: apiProxy
		},
		preview: {
			proxy: apiProxy
		},
		plugins: [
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
