/** Key caps as printed on a keyboard, shared by the menu, the HUD and the how-to cards. */
import { icon, type IconName } from './icons';
import { MOUSE_ICONS } from './iconSlots';

/** Key caps that carry an icon next to their word. */
export const KEY_ICONS: Readonly<Record<string, IconName>> = {
  Shift: 'key-shift',
  Drag: MOUSE_ICONS.drag,
  Wheel: MOUSE_ICONS.wheel,
  Click: MOUSE_ICONS.click,
};

/** Key caps for a control, e.g. W A S D. */
export function keyCaps(keys: readonly string[]): HTMLElement[] {
  return keys.map((key) => {
    const cap = document.createElement('kbd');
    cap.className = 'ui-key';
    cap.textContent = key;
    if (Object.hasOwn(KEY_ICONS, key)) cap.prepend(icon(KEY_ICONS[key], { size: 's' }));
    return cap;
  });
}
