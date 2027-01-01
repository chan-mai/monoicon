import * as v from 'valibot';
import { defineApiHandler } from '../../utils/api-handler';
import { parseQuery } from '../../utils/validation';

const querySchema = v.object({
	gamut: v.optional(v.picklist(['srgb', 'display-p3']), 'srgb'),
});

export default defineApiHandler(event => {
	const { gamut } = parseQuery(event, querySchema);
	return gamut === 'display-p3' ? generatePaletteP3() : generatePalette();
});
