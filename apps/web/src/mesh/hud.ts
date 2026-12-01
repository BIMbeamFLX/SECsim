/**
 * HUD of the mesh: the channel chip and the feed in the notice slot, the sticker stamp, and
 * the survey card with the Builder notebook. The notebook is generated from rules.data.ts, so
 * it cannot drift from the numbers the game uses. Texts come from lines.data.ts.
 */
import './mesh.css';
import { type Art2dKey, withArt2d } from '../art2d';
import { icon } from '../ui/icons';
import { hudSlot } from '../ui/slots';
import { FEEL } from './feel.data';
import { nodeCount, placeCount } from './explain';
import { fill, LINES } from './lines.data';
import type { NetState } from './network';
import { type Confidence, type RealismId, RULE_KEYS, type RuleKey, RULES, STAGE_NOW } from './rules.data';
import type { Sticker } from './store';

/**
 * The die-cut sticker badges of First Light (`b3-fl-stickers`, 256x256): Hill Whisperer,
 * Certified Hill Enjoyer, Antenna Farmer. Names stay text; the radios are LoRa, never FIPS.
 */
export const STICKER_ART = {
  under: 'mesh-stickers-under',
  par: 'mesh-stickers-par',
  over: 'mesh-stickers-over',
} as const satisfies Record<Sticker, Art2dKey>;

/** Shown size of a sticker, CSS pixels: on the stamp and on the survey card. */
export const STICKER_PX = { stamp: 128, card: 96 } as const;

const stickerUrls = new Map<Sticker, string>();

/** The sticker picture into `slot` (first), at once if loaded, else as soon as it loads. */
function stickerPicture(slot: HTMLElement, kind: Sticker, px: number): void {
  const put = (url: string): void => {
    if (slot.querySelector('.mesh-sticker-art')) return;
    const image = document.createElement('img');
    image.className = 'mesh-sticker-art';
    image.src = url;
    image.alt = '';
    image.width = image.height = px;
    image.draggable = false;
    slot.prepend(image);
  };
  const known = stickerUrls.get(kind);
  if (known) put(known);
  else
    void withArt2d(STICKER_ART[kind], (url) => {
      stickerUrls.set(kind, url);
      put(url);
    });
}

/** One row of the Builder notebook. */
export interface NotebookRow {
  key: RuleKey;
  say: string;
  term: string;
  value: string;
  source: string;
  confidence: Confidence;
}

function valueText(value: unknown, unit: string): string {
  const shown = Array.isArray(value)
    ? value.join(', ')
    : typeof value === 'boolean'
      ? value
        ? 'on'
        : 'off'
      : typeof value === 'number'
        ? String(Math.round(value * 1000) / 1000)
        : String(value);
  return unit === 'flag' || unit === 'text' ? shown : `${shown} ${unit}`;
}

/**
 * The notebook: one row per rule of the data file, in its order, for the stages the player has
 * reached. Source shows the rule's basis in player words; the dev source stays in the file.
 */
export function notebookRows(stage: number = STAGE_NOW): NotebookRow[] {
  return RULE_KEYS.filter((key) => RULES[key].stage <= stage).map((key) => {
    const rule = RULES[key];
    const words = LINES.notebook[key];
    return {
      key,
      say: words.say,
      term: words.term,
      value: valueText(rule.value, rule.unit),
      source: rule.basis,
      confidence: rule.confidence,
    };
  });
}

/** The realism badge of the notebook: which optimism preset the mesh runs on. */
export function presetBadge(preset: RealismId): string {
  return fill(LINES.card.preset, { preset: LINES.presets[preset] });
}

/** Text of the channel chip. */
export function chipText(state: Pick<NetState, 'placesOnAir' | 'targets' | 'planted' | 'par'>, done: boolean): string {
  const values = {
    channel: LINES.channel,
    onAir: state.placesOnAir,
    places: state.targets.length,
    nodes: nodeCount(state.planted),
    par: state.par,
  };
  return fill(done ? LINES.chip.done : LINES.chip.progress, values);
}

/** What the line under the chip knows about this moment. */
export interface NextContext {
  done: boolean;
  carrying: boolean;
  planted: number;
  /** Places still dark. */
  placesLeft: number;
  aiming: boolean;
  /** Best string of the preview while aiming, or null. */
  preview: 'good' | 'shaky' | 'none' | null;
  /** At a crate with antennas, hands empty. */
  atCrate: boolean;
  /** Name of a free perch the player stands under, or null. */
  perch: string | null;
  /** Next to an antenna that fell over. */
  flipped: boolean;
}

/** The next step under the chip, in plain words, for every moment of the loop. */
export function nextStepText(c: NextContext): string {
  const next = LINES.chip.next;
  if (c.aiming) {
    if (!c.carrying) return next.surveying;
    if (c.preview === 'good') return next.good;
    if (c.preview === 'shaky') return next.shaky;
    return next.blocked;
  }
  if (c.flipped) return next.flipped;
  if (c.done) return next.free;
  if (c.carrying) return c.perch ? fill(next.aimPerch, { perch: c.perch }) : next.aim;
  if (c.atCrate) return next.take;
  if (c.planted === 0) return next.crate;
  return fill(next.places, { places: placeCount(c.placesLeft) });
}

/** Which "Next:" lines the chip shows: all, only those of a move in play, or none. */
export type NextShow = 'all' | 'play' | 'none';

/**
 * The next step under the chip. Under 'play' the lines that send the player to the game from
 * elsewhere (the crate, the places still dark) stay silent: the goal chip names the one goal.
 */
export function chipNextText(c: NextContext, show: NextShow): string {
  const inPlay = c.aiming || c.flipped || c.done || c.carrying || c.atCrate;
  return show === 'none' || (show === 'play' && !inPlay) ? '' : nextStepText(c);
}

/** What the survey card shows. */
export interface CardModel {
  holeId: keyof typeof LINES.hole;
  state: NetState;
  /** The next step, as under the chip. */
  next: string;
  lastWhy: string | null;
  sticker: { kind: Sticker; name: string; note: string } | null;
  numbers: boolean;
  /** Realism preset of the mesh, shown as a badge in the notebook. */
  preset: RealismId;
  /** One line per link, shown with the numbers toggle. */
  linkLines: string[];
}

/** The HUD parts of the mesh. */
export interface MeshHud {
  /** Chip text, the next step under it, and its states. */
  setChip(text: string, next: string, done: boolean, carrying: boolean): void;
  /** Add a line to the feed; npc marks a character speaking. */
  feed(text: string, npc?: boolean): void;
  /** The last lines of the feed, newest last (also the faded ones). */
  feedLog(): string[];
  /** The sticker stamp; with a kind it shows the painted sticker above the name. */
  stamp(name: string, note: string, kind?: Sticker): void;
  readonly cardOpen: boolean;
  openCard(model: CardModel): void;
  closeCard(): void;
  /** Called when the player clicks the chip. */
  onChip(run: () => void): void;
  update(dt: number): void;
  dispose(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

/** One column per UTF-8 byte. The high bit is at the top of the receiver display. */
function packetTrace(text: string): HTMLSpanElement {
  const trace = el('span', 'mesh-packet-trace');
  trace.setAttribute('aria-hidden', 'true');
  for (const [index, byte] of new TextEncoder().encode(text).slice(0, 12).entries()) {
    const column = el('span', '', trace);
    column.style.setProperty('--clock', index + '');
    for (let bit = 7; bit >= 0; bit--) {
      const pixel = el('i', '', column);
      if (byte & (1 << bit)) pixel.className = 'on';
    }
    el('b', '', column, byte.toString(16).padStart(2, '0').toUpperCase());
  }
  return trace;
}

/** Build the mesh HUD inside the game's HUD container. */
export function createMeshHud(
  container: HTMLElement,
  onNumbers: (on: boolean) => void,
): MeshHud {
  const notice = hudSlot(container, 'notice');
  const top = hudSlot(container, 'top');
  // The chip is a button: it opens the survey card, and under it stands the next step.
  const chip = el('button', 'hud-panel mesh-chip', notice);
  chip.type = 'button';
  const chipRow = el('span', 'mesh-chip-row', chip);
  chipRow.append(icon('tech-meshtastic', { lead: true }));
  const chipLabel = el('span', '', chipRow);
  const chipCarry = el('span', 'mesh-chip-carry', chipRow, LINES.chip.carrying);
  chipCarry.hidden = true;
  const chipNext = el('span', 'mesh-chip-next', chip);
  let chipClick: () => void = () => undefined;
  chip.addEventListener('click', (event) => {
    event.stopPropagation();
    chipClick();
    chip.blur();
  });
  const feedBox = el('div', 'mesh-feed', notice);
  const card = el('div', 'hud-panel mesh-card', container);
  card.hidden = true;
  let stampNode: HTMLElement | null = null;
  let stampLeft = 0;
  const lines: { node: HTMLElement; age: number }[] = [];
  const log: string[] = [];
  let lastChip = '';
  let lastPacket = '';

  function renderCard(model: CardModel): void {
    card.replaceChildren();
    const hole = LINES.hole[model.holeId];
    const channel = el('div', 'mesh-card-kicker', card, LINES.card.kicker);
    if (lastPacket) channel.append(packetTrace(lastPacket));
    const title = el('h2', '', card, hole.title);
    title.prepend(icon('tech-meshtastic', { size: 'l', lead: true }));
    el('p', '', card, hole.brief);
    el('p', 'mesh-card-next', card, model.next);
    if (model.sticker) {
      el('h3', '', card, LINES.card.sticker);
      const badge = el('div', 'mesh-card-sticker', card, model.sticker.name);
      stickerPicture(badge, model.sticker.kind, STICKER_PX.card);
      el('p', 'mesh-card-dim', card, model.sticker.note);
    }
    el('h3', '', card, LINES.card.places);
    const places = el('ul', 'mesh-card-places', card);
    for (const target of model.state.targets) {
      const item = el('li', target.onAir ? 'is-on' : '', places);
      item.append(icon(target.onAir ? 'found' : 'goal', { size: 's' }));
      el('span', '', item, LINES.targets[target.id as keyof typeof LINES.targets] ?? target.id);
      el('small', '', item, target.onAir ? LINES.card.onAir : LINES.card.dark);
    }
    el('h3', '', card, LINES.card.network);
    el('p', '', card, fill(LINES.card.nodes, { nodes: nodeCount(model.state.planted), par: model.state.par }));
    el('h3', '', card, LINES.card.lastWhy);
    el('p', '', card, model.lastWhy ?? LINES.card.noWhy);
    el('p', 'mesh-card-dim', card, LINES.card.keys);

    const notebook = el('details', '', card);
    el('summary', '', notebook, LINES.card.notebook);
    el('p', 'mesh-card-dim', notebook, LINES.card.notebookLead);
    const badge = el('p', 'mesh-card-badge', notebook, presetBadge(model.preset));
    badge.dataset.preset = model.preset;
    const toggle = el('label', '', notebook);
    const box = el('input', '', toggle);
    box.type = 'checkbox';
    box.checked = model.numbers;
    box.addEventListener('change', () => onNumbers(box.checked));
    toggle.append(LINES.card.numbers);
    if (model.numbers && model.linkLines.length > 0) {
      const list = el('ul', 'mesh-card-links', notebook);
      for (const line of model.linkLines) el('li', '', list, line);
    }
    const table = el('table', '', notebook);
    const head = el('tr', '', el('thead', '', table));
    for (const column of LINES.card.columns) el('th', '', head, column);
    const body = el('tbody', '', table);
    for (const row of notebookRows()) {
      const tr = el('tr', '', body);
      tr.dataset.rule = row.key;
      el('td', '', tr, row.say);
      el('td', '', tr, row.term);
      el('td', '', tr, row.value);
      el('td', '', tr, row.source);
      el('td', row.confidence === 'placeholder' ? 'is-placeholder' : '', tr, row.confidence);
    }
    const link = el('a', '', el('p', '', notebook), LINES.card.link);
    link.href = LINES.card.linkUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.prepend(icon('link', { size: 's', lead: true }));
    el('p', 'mesh-card-dim', card, LINES.card.close);
  }

  return {
    setChip(text, next, done, carrying): void {
      if (chipNext.textContent !== next) chipNext.textContent = next;
      if (text !== lastChip) {
        chipLabel.textContent = text;
        if (lastChip !== '') {
          chip.classList.remove('is-bump');
          // Restart the bump animation.
          void chip.offsetWidth;
          chip.classList.add('is-bump');
        }
        lastChip = text;
      }
      chip.classList.toggle('is-done', done);
      chipCarry.hidden = !carrying;
    },
    feed(text, npc = false): void {
      log.push(text);
      if (log.length > 40) log.shift();
      const node = el('div', npc ? 'mesh-feed-line is-npc' : 'mesh-feed-line', feedBox, text);
      if (!npc) {
        lastPacket = text;
        node.prepend(packetTrace(text));
        const channel = card.querySelector('.mesh-card-kicker');
        if (!card.hidden && channel) {
          channel.querySelector('.mesh-packet-trace')?.remove();
          channel.append(packetTrace(text));
        }
      }
      lines.push({ node, age: 0 });
      while (lines.length > FEEL.feedLines) lines.shift()?.node.remove();
    },
    feedLog: () => [...log],
    stamp(name, note, kind): void {
      stampNode?.remove();
      stampNode = el('div', 'mesh-stamp', top, name);
      el('small', '', stampNode, note);
      if (kind) stickerPicture(stampNode, kind, STICKER_PX.stamp);
      stampLeft = 7;
    },
    get cardOpen(): boolean {
      return !card.hidden;
    },
    openCard(model): void {
      renderCard(model);
      card.hidden = false;
    },
    closeCard(): void {
      card.hidden = true;
    },
    onChip(run): void {
      chipClick = run;
    },
    update(dt): void {
      for (const line of lines) {
        line.age += dt;
        if (line.age > FEEL.feedLineS) line.node.classList.add('is-old');
      }
      while (lines.length > 0 && lines[0].age > FEEL.feedLineS + 1) lines.shift()?.node.remove();
      if (stampNode) {
        stampLeft -= dt;
        if (stampLeft <= 0) {
          stampNode.remove();
          stampNode = null;
        }
      }
    },
    dispose(): void {
      chip.remove();
      feedBox.remove();
      card.remove();
      stampNode?.remove();
    },
  };
}
