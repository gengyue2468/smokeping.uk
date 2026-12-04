import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const apiProxy = {
	'/api': {
		target: process.env.SMOKEPING_API_PROXY_TARGET || 'http://127.0.0.1:9108',
		changeOrigin: true
	}
};

export default defineConfig({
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
});
