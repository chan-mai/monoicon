// Nitroのunwasmプラグインが解決するwasmモジュール
declare module '@jsquash/jxl/codec/enc/jxl_enc.wasm' {
	const wasm: NonNullable<Parameters<typeof import('@jsquash/jxl/encode').init>[0]>;
	export default wasm;
}

declare module '@jsquash/webp/codec/enc/webp_enc.wasm' {
	const wasm: NonNullable<Parameters<typeof import('@jsquash/webp/encode').init>[0]>;
	export default wasm;
}
