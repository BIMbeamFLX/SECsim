import { icon } from '../../ui/icons';
import { hudSlot } from '../../ui/slots';

/** How long a HUD warning stays, milliseconds. */
const WARNING_MS = 8000;
const MISSING_MODEL = 'file is missing or not a glTF';

/** Short reason for a failed model download; parser noise becomes one plain sentence. */
export function describeLoadError(error: unknown): string {
  const reason = error instanceof Error ? error.message : String(error);
  if (/json|unexpected token|not found|\b404\b|failed to fetch|magic/i.test(reason)) {
    return MISSING_MODEL;
  }
  return reason.length > 80 ? `${reason.slice(0, 77)}...` : reason;
}

/** A fresh checkout can lack a whole cast. Show one notice and log each missing test model. */
export function modelWarnings(fixture: boolean, show: (message: string) => void) {
  let announced = false;
  return (message: string): void => {
    if (!fixture || !message.endsWith(MISSING_MODEL)) return show(message);
    console.debug(message);
    if (!announced) show('Test world · Using stand-in characters');
    announced = true;
  };
}

/** Log a warning and show it for a few seconds as a notice under the goal chip of the HUD. */
export function showHudWarning(container: HTMLElement, message: string): void {
  console.warn(message);
  const panel = document.createElement('div');
  panel.className = 'hud-panel hud-warning';
  panel.append(icon('warning', { size: 's', lead: true }), message);
  hudSlot(container, 'notice').append(panel);
  setTimeout(() => panel.remove(), WARNING_MS);
}
