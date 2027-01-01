import { ERROR_MESSAGES } from '#shared/errors/messages';
import { formatError, parseProblem } from '#shared/errors/problem';

import type { AppProblem, Translator } from '#shared/errors/problem';

export const jaTranslator: Translator = {
	has(key: string): boolean {
		return Object.hasOwn(ERROR_MESSAGES, key);
	},
	t(key: string, params?: Record<string, unknown>): string {
		const message = ERROR_MESSAGES[key] ?? '';
		return message.replace(/\{([^{}]+)\}/g, (match, name: string) => {
			const value = params?.[name];
			return value === undefined ? match : String(value);
		});
	},
};

export function problemMessage(p: AppProblem): string {
	if (p.known) return formatError(jaTranslator, p.problem.code, p.status, p.problem.params);
	const candidates = [`errors.${p.code.split('.')[0]}._default`, p.status >= 500 ? 'errors._5xx' : 'errors._4xx'];
	const key = candidates.find(k => jaTranslator.has(k)) ?? 'errors._unknown';
	return jaTranslator.t(key);
}

function hasGetMethod(value: object): value is { get(name: string): unknown } {
	return 'get' in value && typeof value.get === 'function';
}

export async function parseFetchError(err: unknown): Promise<AppProblem> {
	let status: number | undefined;
	let contentType: string | null = null;
	let data: unknown;
	if (typeof err === 'object' && err !== null) {
		const source: object = err;
		if ('status' in source && typeof source.status === 'number') status = source.status;
		if ('response' in source && typeof source.response === 'object' && source.response !== null) {
			const response: object = source.response;
			if (status === undefined && 'status' in response && typeof response.status === 'number') status = response.status;
			if ('headers' in response && typeof response.headers === 'object' && response.headers !== null) {
				const headers: object = response.headers;
				if (hasGetMethod(headers)) {
					const value = headers.get('content-type');
					if (typeof value === 'string') contentType = value;
				}
			}
		}
		if ('data' in source) data = source.data;
	}

	let body: unknown = data;
	if (typeof Blob !== 'undefined' && data instanceof Blob) {
		const text = await data.text();
		if (text.length === 0) {
			body = text;
		} else {
			try {
				body = JSON.parse(text);
			} catch {
				body = text;
			}
		}
	} else if (typeof data === 'string') {
		try {
			body = JSON.parse(data);
		} catch {
			body = data;
		}
	}

	return parseProblem(status ?? 500, contentType, body);
}

export async function toV2Error(err: unknown): Promise<Error> {
	const p = await parseFetchError(err);
	return new Error(problemMessage(p), { cause: err });
}
