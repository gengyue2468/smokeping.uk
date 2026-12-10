import axios, {
	type AxiosError,
	type AxiosInstance,
	type AxiosRequestConfig,
	type AxiosResponse
} from 'axios';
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
	return (error instanceof HttpError && error.isCanceled) || axios.isCancel(error);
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

function normalizeError(error: unknown): HttpError {
	if (error instanceof HttpError) return error;

	if (axios.isCancel(error)) {
		return new HttpError({
			message: 'Request canceled',
			code: 'ERR_CANCELED',
			isCanceled: true,
			cause: error
		});
	}

	if (axios.isAxiosError(error)) {
		const axiosError = error as AxiosError;
		const status = axiosError.response?.status;
		const data = axiosError.response?.data;
		const retryAfter: unknown = axiosError.response?.headers?.['retry-after'];
		const fallback = status ? `Request failed with status ${status}` : axiosError.message;

		return new HttpError({
			message: extractErrorMessage(data, fallback || 'Network error'),
			status,
			retryAfter: typeof retryAfter === 'string' ? retryAfter : undefined,
			code: axiosError.code,
			data,
			isCanceled: axiosError.code === 'ERR_CANCELED',
			cause: error
		});
	}

	return new HttpError({
		message: error instanceof Error ? error.message : 'Unknown request error',
		cause: error
	});
}

const baseURL = resolveApiBase(import.meta.env.VITE_API_BASE_URL, import.meta.env.DEV);

export const httpClient: AxiosInstance = axios.create({
	baseURL,
	timeout: 15_000,
	headers: {
		Accept: 'application/json'
	}
});

httpClient.interceptors.request.use(
	(config) => config,
	(error) => Promise.reject(normalizeError(error))
);

httpClient.interceptors.response.use(
	(response: AxiosResponse) => response,
	(error) => Promise.reject(normalizeError(error))
);

export const http = {
	async request<T>(config: AxiosRequestConfig): Promise<T> {
		const response = await httpClient.request<T>(config);
		return response.data;
	},

	async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
		const response = await httpClient.get<T>(url, config);
		return response.data;
	},

	async post<T, D = unknown>(url: string, data?: D, config?: AxiosRequestConfig): Promise<T> {
		const response = await httpClient.post<T>(url, data, config);
		return response.data;
	},

	async put<T, D = unknown>(url: string, data?: D, config?: AxiosRequestConfig): Promise<T> {
		const response = await httpClient.put<T>(url, data, config);
		return response.data;
	},

	async patch<T, D = unknown>(url: string, data?: D, config?: AxiosRequestConfig): Promise<T> {
		const response = await httpClient.patch<T>(url, data, config);
		return response.data;
	},

	async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
		const response = await httpClient.delete<T>(url, config);
		return response.data;
	}
};
