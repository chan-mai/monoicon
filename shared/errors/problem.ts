import * as v from 'valibot';
import { KNOWN_CODES, catalogEntryOf, paramsSchemaOf } from './catalog';

import type { CatalogCode, ErrorParamsMap, KnownProblem } from './catalog';

export type FieldProblem = { code: string; pointer: string; params?: Record<string, unknown> };

export type ProblemBody = {
	type: string;
	status: number;
	code: string;
	detail: string;
	instance?: string;
	params?: Record<string, unknown>;
	errors?: FieldProblem[];
};

export type AppProblem =
	| { known: true; status: number; problem: KnownProblem; errors: FieldProblem[]; instance?: string }
	| { known: false; status: number; code: string; errors: FieldProblem[]; instance?: string };

export interface Translator {
	has(key: string): boolean;
	t(key: string, params?: Record<string, unknown>): string;
}

export type AppErrorArgs = {
	[K in CatalogCode]: K extends keyof ErrorParamsMap
		? [code: K, options: { params: ErrorParamsMap[K]; cause?: unknown; errors?: FieldProblem[] }]
		: [code: K, options?: { cause?: unknown; errors?: FieldProblem[] }];
}[CatalogCode];

export class AppError extends Error {
	readonly code: CatalogCode;
	readonly params?: Record<string, unknown>;
	readonly errors?: FieldProblem[];

	constructor(...args: AppErrorArgs) {
		const [code, options] = args as [
			CatalogCode,
			{ params?: Record<string, unknown>; cause?: unknown; errors?: FieldProblem[] } | undefined,
		];
		super(catalogEntryOf(code)?.detail ?? 'Application error', { cause: options?.cause });
		this.name = 'AppError';
		this.code = code;
		if (options?.params !== undefined) this.params = options.params;
		if (options?.errors !== undefined) this.errors = options.errors;
	}
}

function parseFieldProblem(item: unknown): FieldProblem | undefined {
	if (typeof item !== 'object' || item === null || Array.isArray(item)) return undefined;
	if (!('code' in item) || typeof item.code !== 'string') return undefined;
	if (!('pointer' in item) || typeof item.pointer !== 'string') return undefined;
	const field: FieldProblem = { code: item.code, pointer: item.pointer };
	const params =
		'params' in item && typeof item.params === 'object' && item.params !== null && !Array.isArray(item.params) ? item.params : undefined;
	if (params !== undefined) field.params = params as Record<string, unknown>;
	return field;
}

export function parseProblem(status: number, contentType: string | null, body: unknown): AppProblem {
	const mediaType = contentType?.split(';', 1)[0]?.trim().toLowerCase();
	const isProblem = mediaType === 'application/problem+json' && typeof body === 'object' && body !== null && !Array.isArray(body);
	const b = (isProblem ? body : {}) as Record<string, unknown>;
	const code = typeof b.code === 'string' ? b.code : `http.${status}`;
	const errors: FieldProblem[] = [];
	if (Array.isArray(b.errors)) {
		for (const item of b.errors) {
			const field = parseFieldProblem(item);
			if (!field) continue;
			const normalized: FieldProblem = { code: field.code, pointer: field.pointer };
			if (KNOWN_CODES.has(field.code)) {
				const schema = paramsSchemaOf(field.code);
				if (schema !== undefined) {
					const result = v.safeParse(schema, field.params);
					if (result.success) normalized.params = result.output as Record<string, unknown>;
				}
			}
			errors.push(normalized);
		}
	}
	const instance = typeof b.instance === 'string' ? b.instance : undefined;

	if (KNOWN_CODES.has(code)) {
		const schema = paramsSchemaOf(code);
		if (schema !== undefined) {
			const result = v.safeParse(schema, b.params);
			if (result.success) {
				return {
					known: true,
					status,
					problem: { code, params: result.output } as KnownProblem,
					errors,
					...(instance ? { instance } : {}),
				};
			}
		} else {
			return {
				known: true,
				status,
				problem: { code } as KnownProblem,
				errors,
				...(instance ? { instance } : {}),
			};
		}
	}
	return { known: false, status, code, errors, ...(instance ? { instance } : {}) };
}

export function formatError(tr: Translator, code: string, status: number, params?: Record<string, unknown>): string {
	const candidates = [`errors.${code}`, `errors.${code.split('.')[0]}._default`, status >= 500 ? 'errors._5xx' : 'errors._4xx'];
	const key = candidates.find(k => tr.has(k)) ?? 'errors._unknown';
	return tr.t(key, params);
}

export function fieldLabel(tr: Translator, form: string, pointer: string): string {
	const normalized = pointer.replace(/\/\d+/g, '/*');
	const key = `fields.${form}${normalized.replaceAll('/', '.')}`;
	return tr.has(key) ? tr.t(key) : pointer;
}
