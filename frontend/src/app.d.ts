// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	const __BUILD_TIME__: string;

	interface ImportMetaEnv {
		readonly VITE_API_BASE_URL?: string;
	}

	namespace App {
		interface Error {
			code?: string;
		}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
