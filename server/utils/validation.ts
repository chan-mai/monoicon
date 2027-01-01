import * as v from 'valibot';
import { AppError } from '../../shared/errors/problem';

import type { CatalogCode } from '../../shared/errors/catalog';
import type { FieldProblem } from '../../shared/errors/problem';
import type { ApiEvent } from './api-handler';

export function parseQuery<TSchema extends v.GenericSchema>(event: ApiEvent, schema: TSchema): v.InferOutput<TSchema> {
	const parsed = v.safeParse(schema, getQuery(event));
	if (parsed.success) return parsed.output;

	const errors: FieldProblem[] = parsed.issues.map(issue => {
		const segments = (issue.path ?? []).map(item => String(item.key)).map(seg => seg.replace(/~/g, '~0').replace(/\//g, '~1'));
		const pointer = segments.length === 0 ? '' : `/${segments.join('/')}`;
		const field = issue.path?.[0]?.key;
		let code: CatalogCode;
		let params: Record<string, unknown> | undefined;
		if (issue.received === 'undefined') {
			code = 'validation.required';
		} else if (field === 'color') {
			code = 'validation.invalid_color';
		} else if (field === 'size') {
			code = 'validation.invalid_size';
			params = { min: 1, max: 2048 };
		} else if (field === 'format') {
			code = 'validation.invalid_format';
		} else if (field === 'gamut') {
			code = 'validation.invalid_gamut';
		} else {
			code = 'validation.invalid_value';
		}
		return { code, pointer, ...(params ? { params } : {}) };
	});
	throw new AppError('validation.failed', { errors });
}
