import './padNotice.css';

/** What each controller button does, shown when a pad connects. */
export const PAD_HELP: readonly (readonly [string, string])[] = [
  ['Left stick', 'Walk or ride'],
  ['Right stick', 'Look · hold LT to zoom'],
  ['A', 'Interact, advance, press'],
  ['B / Start', 'Back · phone'],
  ['X', 'Talk'],
  ['Y', 'Space (serve, jump)'],
  ['LB / RB / R3', 'Reply 1 / 2 / 3'],
  ['RT', 'Sprint or boost'],
  ['View / L3', 'Map / messages'],
  ['D-pad', 'Move through a menu, A presses'],
];

const SHOW_MS = 9000;

/** Show a short card with the button layout whenever a controller connects. */
export function installPadNotice(win: Window = window): void {
  let card: HTMLElement | null = null;
  let timer = 0;
  win.addEventListener('gamepadconnected', () => {
    card?.remove();
    card = win.document.createElement('aside');
    card.className = 'pad-notice';
    card.setAttribute('role', 'status');
    const title = win.document.createElement('strong');
    title.textContent = 'Controller connected';
    const list = win.document.createElement('dl');
    for (const [button, action] of PAD_HELP) {
      const dt = win.document.createElement('dt');
      dt.textContent = button;
      const dd = win.document.createElement('dd');
      dd.textContent = action;
      list.append(dt, dd);
    }
    card.append(title, list);
    win.document.body.append(card);
    win.clearTimeout(timer);
    timer = win.setTimeout(() => card?.remove(), SHOW_MS);
  });
}
