import * as v from 'valibot';
import { AppError } from '../../../shared/errors/problem';
import { defineApiHandler } from '../../utils/api-handler';
import { parseQuery } from '../../utils/validation';

import type { Rgb } from '../../utils/encode';

const querySchema = v.object({
	color: cssColorSchema,
	size: v.optional(v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(1), v.maxValue(2048)), '512'),
	format: v.optional(v.picklist(['png', 'jpeg', 'webp', 'jxl', 'ppm']), 'png'),
});

export default defineApiHandler(async event => {
	const { color, size, format: formatId } = parseQuery(event, querySchema);
	const format = FORMATS.find(f => f.id === formatId) ?? DEFAULT_FORMAT;

	const inSrgb = isInSrgb(color);
	if (!inSrgb && format.id !== 'png') {
		throw new AppError('icon.color_outside_srgb');
	}

	let body: Uint8Array;
	if (!inSrgb) {
		// sRGB外はDisplay P3のPNGで出力
		body = await encodeSolidPng(size, cssToP38(color) as Rgb, true);
	} else {
		const rgb = cssToSrgb8(color) as Rgb;
		if (format.id === 'png') {
			body = await encodeSolidPng(size, rgb);
		} else if (format.id === 'jpeg') {
			body = encodeSolidJpeg(size, rgb);
		} else if (format.id === 'webp') {
			body = await encodeSolidWebp(size, rgb);
		} else if (format.id === 'ppm') {
			body = encodeSolidPpm(size, rgb);
		} else {
			body = await encodeSolidJxl(size, rgb);
		}
	}

	setHeader(event, 'Content-Type', format.mime);
	setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable');
	if (getQuery(event).download !== undefined) {
		setHeader(event, 'Content-Disposition', `attachment; filename="monoicon-${colorToSlug(color)}-${size}.${format.ext}"`);
	}
	return body;
});
