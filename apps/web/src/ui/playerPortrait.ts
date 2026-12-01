import { type Art2dKey, withArt2d } from '../art2d';
import { readStored, safeStorage, writeStored, type StorageLike } from '../collectibles/store';
import { SIX_HUNDRED_AVATARS, sixHundredPortrait } from '../npc/participantPortraits';
import { icon } from './icons';
import { CHECK_ICON } from './iconSlots';

export const PLAYER_PORTRAIT_KEY = 'secsim.player.portrait.v1';

/** Keep an explicitly chosen participant portrait in this browser. */
export function playerPortraitPreference(storage: StorageLike | null = safeStorage()) {
  const saved = readStored(PLAYER_PORTRAIT_KEY, storage);
  let selected = saved && SIX_HUNDRED_AVATARS.includes(saved) ? saved : null;
  return {
    get id() { return selected; },
    choose(id: string) {
      if (!SIX_HUNDRED_AVATARS.includes(id)) return;
      selected = id;
      writeStored(PLAYER_PORTRAIT_KEY, id, storage);
    },
  };
}

/** The Builder's own portrait (face wrap, glowing eyes): the player's face until they pick one. */
export const BUILDER_ART = 'portraits-builder' satisfies Art2dKey;

/**
 * What the portrait button shows: the chosen 600.wtf avatar, else the Builder's portrait once it
 * has loaded, else null for the letter B.
 */
export function portraitShown(chosen: string | undefined, builder: string | null): string | null {
  return chosen ?? builder;
}

/** The launcher's portrait button and its keyboard- and touch-accessible picker. */
export function createPlayerPortrait(open: () => void) {
  const preference = playerPortraitPreference();
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'phone-identity';
  button.setAttribute('aria-label', 'Change your player avatar');
  const current = document.createElement('img');
  current.alt = ''; current.width = current.height = 36;
  const initial = document.createElement('span');
  initial.className = 'portrait-initial'; initial.textContent = 'B'; initial.setAttribute('aria-hidden', 'true');
  const caption = document.createElement('span');
  caption.textContent = 'Your avatar';
  button.append(initial, current, caption);
  button.onclick = open;
  let builder: string | null = null;
  function refresh() {
    const url = portraitShown(
      preference.id ? sixHundredPortrait(preference.id) : undefined,
      builder,
    );
    initial.hidden = !!url; current.hidden = !url;
    if (url) current.src = url;
  }
  refresh();
  void withArt2d(BUILDER_ART, (url) => { builder = url; refresh(); });

  const page = document.createElement('section');
  page.className = 'menu-page portrait-page';
  const choices = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = 'Choose your 600.wtf avatar';
  choices.append(legend);
  const grid = document.createElement('div');
  grid.className = 'portrait-grid'; choices.append(grid); page.append(choices);
  // Keep the world's movement handler from cancelling native radio-group navigation.
  grid.addEventListener('keydown', event => {
    if (event.key.startsWith('Arrow')) event.stopPropagation();
  });

  function show() {
    if (grid.childElementCount) return;
    for (const [index, id] of SIX_HUNDRED_AVATARS.entries()) {
      const url = sixHundredPortrait(id);
      if (!url) continue;
      const tile = document.createElement('label'), radio = document.createElement('input');
      radio.type = 'radio'; radio.name = 'secsim-player-portrait'; radio.value = id;
      radio.checked = id === preference.id;
      const title = id.replace(/[-_]+/g, ' ');
      radio.setAttribute('aria-label', 'Avatar ' + (index + 1) + ' · ' + title);
      tile.title = title;
      const art = document.createElement('img');
      art.src = url; art.alt = ''; art.loading = 'lazy'; art.decoding = 'async';
      art.width = art.height = 72;
      const tick = document.createElement('span');
      tick.className = 'portrait-check'; tick.append(icon(CHECK_ICON, { size: 's' }));
      tick.setAttribute('aria-hidden', 'true');
      radio.onchange = () => { if (radio.checked) { preference.choose(id); refresh(); } };
      tile.append(radio, art, tick); grid.append(tile);
    }
  }
  return { page, button, show };
}
