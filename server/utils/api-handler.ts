import { internalCodeOf, toInternalProblem, toProblem } from './problem';

import type { ProblemBody } from '../../shared/errors/problem';

export type ApiEvent = Parameters<typeof getQuery>[0];

export function defineApiHandler<T>(handler: (event: ApiEvent) => Promise<T> | T) {
	return defineEventHandler(async (event): Promise<T> => {
		try {
			return await handler(event);
		} catch (err) {
			const requestIdHeader = getRequestHeader(event, 'x-request-id');
			const requestId = requestIdHeader && /^[A-Za-z0-9_-]{1,64}$/.test(requestIdHeader) ? requestIdHeader : crypto.randomUUID();

			let p: ProblemBody;
			let internalCode: string;
			try {
				p = toProblem(err);
				internalCode = internalCodeOf(err);
			} catch {
				p = toInternalProblem();
				internalCode = p.code;
			}
			p.instance = `urn:request:${requestId}`;

			console.error({ requestId, internalCode, publicCode: p.code, err });

			setResponseStatus(event, p.status);
			setResponseHeader(event, 'content-type', 'application/problem+json');
			setResponseHeader(event, 'x-request-id', requestId);
			await send(event, JSON.stringify(p), 'application/problem+json');
			return undefined as T;
		}
	});
}
