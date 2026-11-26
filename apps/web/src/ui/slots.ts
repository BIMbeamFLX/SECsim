/** Names of the HUD slots other modules put their panels into. */
export type HudSlot = 'top' | 'bottom' | 'notice';

/** The slot element of a HUD container; the container itself where no HUD was built. */
export function hudSlot(container: HTMLElement, slot: HudSlot): HTMLElement {
  return container.querySelector<HTMLElement>(`[data-hud-slot="${slot}"]`) ?? container;
}
