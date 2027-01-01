import * as v from 'valibot';
import { ERROR_CATALOG, PROBLEM_TYPE_BASE, catalogEntryOf, paramsSchemaOf } from '../../shared/errors/catalog';
import { AppError } from '../../shared/errors/problem';

import type { FieldProblem, ProblemBody } from '../../shared/errors/problem';

type CatalogEntry = { status: number; public: boolean; publicAs?: string; detail: string };

const INTERNAL_CODE = 'internal.unexpected';

function findCause<E>(err: unknown, pred: (e: unknown) => e is E): E | undefined {
	const seen = new Set<unknown>();
	let cur: unknown = err;
	for (let hop = 0; hop < 32 && cur !== null && cur !== undefined && !seen.has(cur); hop++) {
		seen.add(cur);
		if (pred(cur)) return cur;
		if (typeof cur !== 'object') return undefined;
		if (!('cause' in cur)) return undefined;
		cur = cur.cause;
	}
	return undefined;
}

function resolvePublic(code: string): { code: string; entry: CatalogEntry } | undefined {
	const seen = new Set<string>();
	let current = code;
	for (;;) {
		if (seen.has(current)) return undefined;
		seen.add(current);
		const entry: CatalogEntry | undefined = catalogEntryOf(current);
		if (!entry) return undefined;
		if (entry.publicAs !== undefined) {
			current = entry.publicAs;
			continue;
		}
		if (!entry.public) return undefined;
		return { code: current, entry };
	}
}

function validateParams(code: string, rawParams: unknown): Record<string, unknown> | undefined {
	const schema = paramsSchemaOf(code);
	if (!schema) return undefined;
	const result = v.safeParse(schema, rawParams);
	return result.success ? (result.output as Record<string, unknown>) : undefined;
}

export function toInternalProblem(): ProblemBody {
	const entry = ERROR_CATALOG[INTERNAL_CODE];
	return {
		type: `${PROBLEM_TYPE_BASE}/${INTERNAL_CODE}`,
		status: entry.status,
		code: INTERNAL_CODE,
		detail: entry.detail,
	};
}

export function internalCodeOf(err: unknown): string {
	const appErr = findCause(err, (e): e is AppError => e instanceof AppError);
	if (appErr) return appErr.code;
	return err instanceof Error ? err.name : 'unknown';
}

export function toProblem(err: unknown): ProblemBody {
	const appErr = findCause(err, (e): e is AppError => e instanceof AppError);
	if (!appErr) return toInternalProblem();

	const resolved = resolvePublic(appErr.code);
	if (!resolved) return toInternalProblem();

	const body: ProblemBody = {
		type: `${PROBLEM_TYPE_BASE}/${resolved.code}`,
		status: resolved.entry.status,
		code: resolved.code,
		detail: resolved.entry.detail,
	};

	const params = validateParams(resolved.code, appErr.params);
	if (params) body.params = params;

	if (appErr.errors && appErr.errors.length > 0) {
		const errors: FieldProblem[] = [];
		for (const element of appErr.errors) {
			if (typeof element.pointer !== 'string') continue;
			const elementResolved = resolvePublic(element.code);
			if (!elementResolved) continue;
			const item: FieldProblem = { code: elementResolved.code, pointer: element.pointer };
			const elementParams = validateParams(elementResolved.code, element.params);
			if (elementParams) item.params = elementParams;
			errors.push(item);
		}
		if (errors.length > 0) body.errors = errors;
	}
	return body;
}
