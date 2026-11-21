/** Worker that generates built-in texture sets off the main thread (see texgenPool.ts). */
import { generateTexturePixels, isTextureName } from './texgen';
import type { TexgenReply, TexgenRequest } from './texgenPool';

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<TexgenRequest>) => void) | null;
  postMessage(message: TexgenReply, transfer: Transferable[]): void;
};

scope.onmessage = (event) => {
  const { id, name, size } = event.data;
  if (!isTextureName(name)) {
    scope.postMessage({ id, error: `Unknown texture set "${name}"` }, []);
    return;
  }
  try {
    const pixels = generateTexturePixels(name, size);
    scope.postMessage({ id, pixels }, [
      pixels.albedo.buffer,
      pixels.normal.buffer,
      pixels.orm.buffer,
    ]);
  } catch (error) {
    scope.postMessage({ id, error: String(error) }, []);
  }
};
