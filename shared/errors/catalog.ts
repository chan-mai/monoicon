import * as v from 'valibot';

export const PROBLEM_TYPE_BASE = 'https://monoicon.mq1.dev/problems';

export const ERROR_CATALOG = {
	'validation.failed': { status: 400, public: true, detail: 'One or more query parameters are invalid' },
	'validation.required': { status: 400, public: true, detail: 'A required parameter is missing' },
	'validation.invalid_color': { status: 400, public: true, detail: 'Expected a valid CSS color string' },
	'validation.invalid_size': {
		status: 400,
		public: true,
		detail: 'Expected an integer between 1 and 2048',
		params: v.object({
			min: v.pipe(v.number(), v.finite()),
			max: v.pipe(v.number(), v.finite()),
		}),
	},
	'validation.invalid_format': { status: 400, public: true, detail: 'Expected one of png, jpeg, webp, jxl or ppm' },
	'validation.invalid_gamut': { status: 400, public: true, detail: 'Expected srgb or display-p3' },
	'validation.invalid_value': { status: 400, public: true, detail: 'Parameter value is invalid' },
	'icon.color_outside_srgb': { status: 400, public: true, detail: 'Color is outside the sRGB gamut; use format=png' },
	'internal.unexpected': { status: 500, public: true, detail: 'An unexpected error occurred' },
	'internal.unavailable': { status: 503, public: true, detail: 'The service is temporarily unavailable' },
} as const;

export type CatalogCode = keyof typeof ERROR_CATALOG;

export type ParamSchemaCode = {
	[K in CatalogCode]: (typeof ERROR_CATALOG)[K] extends { params: unknown } ? K : never;
}[CatalogCode];

export type ErrorParamsMap = {
	[K in ParamSchemaCode]: v.InferOutput<(typeof ERROR_CATALOG)[K]['params']>;
};

export type PublicCode = {
	[K in CatalogCode]: (typeof ERROR_CATALOG)[K] extends { public: true }
		? (typeof ERROR_CATALOG)[K] extends { publicAs: string }
			? never
			: K
		: never;
}[CatalogCode];

export type KnownProblem = {
	[K in PublicCode]: K extends keyof ErrorParamsMap ? { code: K; params: ErrorParamsMap[K] } : { code: K; params?: undefined };
}[PublicCode];

export const KNOWN_CODES: ReadonlySet<string> = new Set(
	(Object.keys(ERROR_CATALOG) as CatalogCode[]).filter((code): code is PublicCode => {
		const entry: { public: boolean; publicAs?: string } = ERROR_CATALOG[code];
		return entry.public && !('publicAs' in entry);
	}),
);

export function catalogEntryOf(code: string): (typeof ERROR_CATALOG)[CatalogCode] | undefined {
	return Object.hasOwn(ERROR_CATALOG, code) ? ERROR_CATALOG[code as CatalogCode] : undefined;
}

export function paramsSchemaOf(code: string): v.GenericSchema | undefined {
	const entry = catalogEntryOf(code);
	if (!entry || !('params' in entry)) return undefined;
	return entry.params;
}
