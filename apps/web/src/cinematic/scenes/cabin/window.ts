/**
 * Hand-off between the approach set and the cabin set: the approach set registers a function
 * that draws the outside into the cabin's window target; the cabin calls it before each frame of
 * its shots. Kept in its own tiny module so the approach set does not import the cabin.
 */
import type { WebGLRenderer, WebGLRenderTarget } from 'three';

/**
 * Draws the view out of the hero window into target (WINDOW_VIEW.width x height, linear HDR),
 * typically with a camera placed by placeWindowCamera(). Returns false to keep the painted plate,
 * e.g. for shot 11 on the rainy apron. shot is the storyboard number, t seconds into it.
 */
export type WindowViewRenderer = (
  renderer: WebGLRenderer,
  target: WebGLRenderTarget,
  shot: number,
  t: number,
) => boolean;

let provider: WindowViewRenderer | null = null;

/** Register (or with null remove) the outside view; call from the approach set's init/dispose. */
export function provideWindowView(render: WindowViewRenderer | null): void {
  provider = render;
}

/** The registered outside view, if any. */
export function windowViewProvider(): WindowViewRenderer | null {
  return provider;
}
