/**
 * Build plugin: @dimforge/rapier3d-compat inlines its WebAssembly as a 4 MB base64 string.
 * In production builds the string is cut out and shipped as a separate .wasm file, which the
 * browser downloads compressed and compiles while streaming.
 */
import type { Plugin } from 'vite';

/** The call in rapier.mjs that decodes the inlined binary; group 1 is the base64 text. */
const INLINE_WASM = /[A-Za-z_$][\w$]*\.toByteArray\("(AGFzbQ[A-Za-z0-9+/=]*)"\)\.buffer/;

/** Module of the compat package that carries the binary. */
const RAPIER_MODULE = /rapier3d-compat[\\/]dist[\\/]rapier\.mjs$/;

/** The base64 binary and the code with it replaced by urlExpression; null if absent. */
export function extractInlineWasm(
  code: string,
  urlExpression: string,
): { base64: string; code: string } | null {
  const match = INLINE_WASM.exec(code);
  if (!match) return null;
  return { base64: match[1], code: code.replace(INLINE_WASM, () => urlExpression) };
}

/** Vite plugin that ships the Rapier binary as its own file (build only). */
export function rapierWasmFile(): Plugin {
  return {
    name: 'secsim-rapier-wasm-file',
    apply: 'build',
    transform(code, id) {
      if (!RAPIER_MODULE.test(id)) return null;
      const placeholder = '__SECSIM_RAPIER_WASM_URL__';
      const found = extractInlineWasm(code, placeholder);
      if (!found) {
        this.warn('rapier3d-compat: inlined binary not found, left as base64');
        return null;
      }
      const ref = this.emitFile({
        type: 'asset',
        name: 'rapier.wasm',
        source: Buffer.from(found.base64, 'base64'),
      });
      return { code: found.code.replace(placeholder, `import.meta.ROLLUP_FILE_URL_${ref}`) };
    },
  };
}
