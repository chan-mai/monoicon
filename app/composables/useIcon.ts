import { toV2Error } from '../utils/problem';

export interface PaletteResponse {
	colors: string[];
	initial: string;
}

export type PaletteGamut = 'srgb' | 'display-p3';

// SSRペイロードとリクエスト間の共有を回避
const inflightPaletteByApp = new WeakMap<object, Promise<boolean>>();

export function useIcon() {
	const nuxtApp = useNuxtApp();
	const palette = useState<string[]>('icon-palette', () => []);
	const color = useState('icon-color', () => '#eadcf0');
	const gamut = useState<PaletteGamut>('icon-gamut', () => 'srgb');
	const paletteError = useState<string>('icon-palette-error', () => '');
	const regenerating = useState<boolean>('icon-palette-regenerating', () => false);
	const seq = useState<number>('icon-palette-seq', () => 0);

	async function fetchPalette(target: PaletteGamut, applyInitial: boolean): Promise<boolean> {
		const requestId = ++seq.value;
		paletteError.value = '';
		regenerating.value = true;
		try {
			const res = await $fetch<PaletteResponse>('/api/v2/palette', { query: { gamut: target } });
			if (requestId !== seq.value) return false;
			gamut.value = target;
			palette.value = res.colors;
			if (applyInitial) color.value = res.initial;
			return true;
		} catch (err) {
			const error = await toV2Error(err);
			if (requestId === seq.value) {
				paletteError.value = error.message;
			}
			return false;
		} finally {
			if (requestId === seq.value) regenerating.value = false;
		}
	}

	async function runPaletteFetch(target: PaletteGamut, applyInitial: boolean): Promise<boolean> {
		const request = fetchPalette(target, applyInitial);
		inflightPaletteByApp.set(nuxtApp, request);
		try {
			return await request;
		} finally {
			if (inflightPaletteByApp.get(nuxtApp) === request) inflightPaletteByApp.delete(nuxtApp);
		}
	}

	async function regeneratePalette(targetGamut?: PaletteGamut): Promise<boolean> {
		return runPaletteFetch(targetGamut ?? gamut.value, false);
	}

	async function initPalette(): Promise<boolean> {
		if (palette.value.length > 0) return true;
		// 進行中の取得を連番で無効化しない
		const inflight = inflightPaletteByApp.get(nuxtApp);
		if (inflight) {
			await inflight;
			return true;
		}
		await runPaletteFetch(gamut.value, true);
		return true;
	}

	return { color, palette, gamut, paletteError, regenerating, regeneratePalette, initPalette };
}
