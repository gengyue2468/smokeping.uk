import { resolveApiBase } from './api-base.js';

export interface HttpErrorOptions {
	message: string;
	status?: number;
	retryAfter?: string;
	code?: string;
	data?: unknown;
	isCanceled?: boolean;
	cause?: unknown;
}

export interface HttpRequestConfig {
	method?: string;
	url?: string;
	params?: Record<string, string | number | boolean | undefined>;
	headers?: Record<string, string>;
	body?: unknown;
	signal?: AbortSignal;
	timeout?: number;
}

export class HttpError extends Error {
	readonly status?: number;
	readonly retryAfter?: string;
	readonly code?: string;
	readonly data?: unknown;
	readonly isCanceled: boolean;

	constructor(options: HttpErrorOptions) {
		super(options.message, { cause: options.cause });
		this.name = 'HttpError';
		this.status = options.status;
		this.retryAfter = options.retryAfter;
		this.code = options.code;
		this.data = options.data;
		this.isCanceled = options.isCanceled ?? false;
	}
}

export function isHttpError(error: unknown): error is HttpError {
	return error instanceof HttpError;
}

export function isCancelError(error: unknown): boolean {
	return (
		(error instanceof HttpError && error.isCanceled) ||
		(error instanceof DOMException && error.name === 'AbortError')
	);
}

function extractErrorMessage(data: unknown, fallback: string): string {
	if (typeof data === 'string' && data.trim()) return data.trim();
	if (data && typeof data === 'object') {
		const record = data as Record<string, unknown>;
		for (const key of ['message', 'error', 'detail']) {
			if (typeof record[key] === 'string' && record[key].trim()) {
				return record[key].trim();
			}
		}
	}
	return fallback;
}

const baseURL = resolveApiBase(import.meta.env.VITE_API_BASE_URL, import.meta.env.DEV);
const DEFAULT_TIMEOUT_MS = 15_000;

interface EarlyRequests {
	base: string;
	p: Record<string, Promise<unknown> | undefined>;
}

// app.html starts the first-load GETs before the bundle is parsed; each is
// consumed at most once, and a failure falls back to a normal request.
function takeEarlyResponse<T>(path: string): Promise<T> | null {
	if (typeof window === 'undefined') return null;
	const early = (window as unknown as { __spEarly?: EarlyRequests }).__spEarly;
	const pending = early?.p[path];
	if (!early || !pending || early.base !== baseURL) return null;
	early.p[path] = undefined;
	return pending as Promise<T>;
}

function buildUrl(path: string, params?: HttpRequestConfig['params']): string {
	const normalizedPath = path.startsWith('/') ? path : `/${path}`;
	let full = `${baseURL}${normalizedPath}`;
	if (params) {
		const search = new URLSearchParams();
		for (const [key, value] of Object.entries(params)) {
			if (value !== undefined) search.set(key, String(value));
		}
		const qs = search.toString();
		if (qs) full += (full.includes('?') ? '&' : '?') + qs;
	}
	return full;
}

async function parseResponseBody(response: Response): Promise<unknown> {
	const contentType = response.headers.get('content-type') ?? '';
	if (contentType.includes('application/json')) {
		return response.json();
	}
	const text = await response.text();
	if (!text) return undefined;
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
}

async function fetchJson<T>(url: string, config: HttpRequestConfig = {}): Promise<T> {
	const timeoutMs = config.timeout ?? DEFAULT_TIMEOUT_MS;
	const controller = new AbortController();
	let timedOut = false;

	const onAbort = () => controller.abort(config.signal?.reason);
	if (config.signal) {
		if (config.signal.aborted) {
			throw new HttpError({
				message: 'Request canceled',
				code: 'ERR_CANCELED',
				isCanceled: true
			});
		}
		config.signal.addEventListener('abort', onAbort, { once: true });
	}

	const timer =
		timeoutMs > 0
			? setTimeout(() => {
					timedOut = true;
					controller.abort();
				}, timeoutMs)
			: null;

	try {
		const headers: Record<string, string> = {
			Accept: 'application/json',
			...config.headers
		};
		const init: RequestInit = {
			method: config.method ?? 'GET',
			headers,
			signal: controller.signal
		};
		if (config.body !== undefined) {
			headers['Content-Type'] ??= 'application/json';
			init.body = typeof config.body === 'string' ? config.body : JSON.stringify(config.body);
		}

		const response = await fetch(buildUrl(url, config.params), init);
		const data = await parseResponseBody(response);

		if (!response.ok) {
			const retryAfter = response.headers.get('retry-after') ?? undefined;
			const fallback = `Request failed with status ${response.status}`;
			throw new HttpError({
				message: extractErrorMessage(data, fallback),
				status: response.status,
				retryAfter,
				data
			});
		}

		return data as T;
	} catch (error: unknown) {
		if (error instanceof HttpError) throw error;
		if (timedOut) {
			throw new HttpError({
				message: `Request timed out after ${timeoutMs}ms`,
				code: 'ECONNABORTED',
				isCanceled: false,
				cause: error
			});
		}
		if (config.signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
			throw new HttpError({
				message: 'Request canceled',
				code: 'ERR_CANCELED',
				isCanceled: true,
				cause: error
			});
		}
		throw new HttpError({
			message: error instanceof Error ? error.message : 'Network error',
			cause: error
		});
	} finally {
		if (timer !== null) clearTimeout(timer);
		config.signal?.removeEventListener('abort', onAbort);
	}
}

export const http = {
	request<T>(config: HttpRequestConfig): Promise<T> {
		return fetchJson<T>(config.url ?? '', config);
	},

	get<T>(url: string, config?: HttpRequestConfig): Promise<T> {
		if (!config?.params && !config?.headers) {
			const early = takeEarlyResponse<T>(url);
			if (early) {
				return early.catch(() => fetchJson<T>(url, { ...config, method: 'GET' }));
			}
		}
		return fetchJson<T>(url, { ...config, method: 'GET' });
	},

	post<T, D = unknown>(url: string, data?: D, config?: HttpRequestConfig): Promise<T> {
		return fetchJson<T>(url, { ...config, method: 'POST', body: data });
	},

	put<T, D = unknown>(url: string, data?: D, config?: HttpRequestConfig): Promise<T> {
		return fetchJson<T>(url, { ...config, method: 'PUT', body: data });
	},

	patch<T, D = unknown>(url: string, data?: D, config?: HttpRequestConfig): Promise<T> {
		return fetchJson<T>(url, { ...config, method: 'PATCH', body: data });
	},

	delete<T>(url: string, config?: HttpRequestConfig): Promise<T> {
		return fetchJson<T>(url, { ...config, method: 'DELETE' });
	}
};
