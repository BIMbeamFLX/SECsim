/**
 * DOM of the lock-in: a comic overlay over the dimmed world (the pattern of
 * minigames/pingpong/view.ts). It draws what index.ts hands it and owns no rules; every click
 * becomes a handler call, every panel button carries the room action it stands for.
 */
import './lockin.css';
import { type IconName, iconSvg } from '../ui/icons';
import { printSvg, stageSvg, svgDefs, type WallModel, wallSvg } from './art';
import {
  type Action,
  type HotspotId,
  iconNames,
  type ItemId,
  LAMPS,
  type NoteId,
  pageOf,
  pagePrint,
  type RoomState,
  type Wall,
  WALL_ORDER,
} from './engine';
import { KEYS, type Line, NOTES, PAGES, PRESS_EXAMPLES, T, WALLS } from './rooms/w1';
import {
  ITEM_ART,
  type ItemGlyph,
  itemGlyph,
  pictureUrl,
  stampFrame,
  useLockinPictures,
} from './pictures';
import type { ShowResult } from './show';
import { sandwichMask, type Shot } from './sandwich';

/** Close-ups that open as a comic panel. */
export type PanelId = 'board' | 'checker' | 'drawer' | 'glass' | 'book' | 'keywall' | 'machine';
/** Hotspots that open a panel when examined. */
export const PANELS: ReadonlySet<string> = new Set<PanelId>([
  'board',
  'checker',
  'drawer',
  'glass',
  'book',
  'keywall',
  'machine',
]);

/** A yes/no card: the bank's offer, brewing, the walk to Friday. */
export interface ConfirmModel {
  lines: Line[];
  choices: string[];
}

/** Friday on stage. */
export interface ShowModel {
  lines: Line[];
  said: Line[];
  choices: string[];
  ticker: string[];
  zaps: number;
  result: ShowResult | null;
  icons: readonly string[];
  /** The wall a beat shows as a comic panel of your room, or null. */
  panel: Wall | null;
}

/** Everything the view draws. */
export interface ViewModel {
  shot?: Shot;
  paused?: boolean;
  departure?: string;
  mode: 'title' | 'room' | 'show';
  wall: Wall;
  room: RoomState;
  icons: readonly string[];
  selected: ItemId | null;
  panel: PanelId | null;
  confirm: ConfirmModel | null;
  lines: Line[];
  /** The last line is the opening's instruction, pinned while the opening drips in. */
  pinned?: boolean;
  toast: Line | null;
  clock: string;
  reveal: boolean;
  help: { bitblitboi: boolean; clanker: boolean };
  show: ShowModel | null;
}

/** What the player can do on the overlay. */
export interface LockinViewHandlers {
  onHot(id: HotspotId): void;
  onItem(id: ItemId): void;
  onAct(action: Action): void;
  onHelp(kind: 'hint' | 'bitblitboi' | 'clanker' | 'back'): void;
  onTurn(step: -1 | 1): void;
  onConfirm(index: number): void;
  onChoice(index: number): void;
  onTitle(): void;
  onPause(): void;
  onNext(): void;
  onDepart(): void;
  onSelf(): void;
  onSkip(): void;
}

/** The overlay. */
export interface LockinView {
  readonly root: HTMLElement;
  render(model: ViewModel): void;
  /** Turn a dial wheel by step; lock and position come from the focused wheel. */
  spin(step: number): boolean;
  dispose(): void;
}

const ITEM_LABEL: Record<string, string> = {
  fob: 'Fob',
  slip: 'Coin slip',
  printed: 'Printed page 7',
  'real-card': 'Real rule card',
  'shadrach-page': "Shadrach's page 3",
};

/** Label of an item in hand. */
export function itemLabel(item: ItemId): string {
  return item.startsWith('note-') ? NOTES[item.slice(5) as NoteId].label : ITEM_LABEL[item];
}

/** Code glyph of each item: the look until its picture loads, and when it fails. */
export const ITEM_GLYPH: Record<ItemGlyph, string> = {
  fob: '<rect x="8" y="10" width="24" height="20" rx="6" fill="#f7931a"/>',
  slip: '<path d="M9 6h22v28H9z" fill="#fbf6e9"/><path d="M13 14h14M13 20h14M13 26h8"/>',
  note: '<path d="M8 8h24v24H8z" fill="#fbf6e9"/><circle cx="20" cy="9" r="3" fill="#c0392b"/>',
  printed: '<path d="M9 6h22v28H9z" fill="#d9d9d9"/><path d="M13 16h14M13 22h14"/>',
  'real-card': '<path d="M6 10h28v20H6z" fill="#7b2d26"/><path d="M11 20h18" stroke="#f1e3c0"/>',
  'shadrach-page': '<path d="M9 6h22v28H9z" fill="#e6f4d9"/><path d="M13 14h14M13 20h14"/>',
};

/** The picture of an item in its inventory slot, 34 x 34, or the code glyph. */
export function itemIcon(item: ItemId): string {
  const glyph = itemGlyph(item);
  const art = ITEM_ART[glyph];
  const url = art ? pictureUrl(art) : null;
  if (url) return `<img class="li-icon" src="${esc(url)}" width="34" height="34" alt="">`;
  return (
    '<svg class="li-icon" viewBox="0 0 40 40" width="34" height="34" stroke="#1b1510" ' +
    `stroke-width="2.5" fill="none">${ITEM_GLYPH[glyph]}</svg>`
  );
}

function esc(text: string): string {
  return text.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c,
  );
}

function act(action: Action): string {
  return esc(JSON.stringify(action));
}

function bubble(line: Line): string {
  return bubbleWith(line, '');
}

/** A line's bubble, `attrs` added to its element. */
function bubbleWith(line: Line, attrs: string): string {
  const who = line.speaker ? `<b class="li-who">${esc(line.speaker)}</b>` : '';
  const kind = line.speaker ? 'li-bubble' : 'li-caption';
  return `<div class="${kind}"${attrs}>${who}<span>${esc(line.text)}</span></div>`;
}

/** The room's lines; above a pinned instruction the newest line stays on a one-line window. */
export function roomLines(m: Pick<ViewModel, 'lines' | 'pinned' | 'confirm'>): string {
  if (m.confirm) return '';
  const keep = m.pinned ? m.lines.length - 2 : -1;
  return m.lines.map((line, i) => bubbleWith(line, i === keep ? ' data-keep="1"' : '')).join('');
}

function button(label: string, attrs: string, extra = ''): string {
  return `<button type="button" class="li-btn ${extra}" ${attrs}>${esc(label)}</button>`;
}

/** A button that shows an icon; attrs carry its aria-label. */
function iconButton(name: IconName, attrs: string, extra = ''): string {
  return `<button type="button" class="li-btn ${extra}" ${attrs}>${iconSvg(name)}</button>`;
}

/** Elements a click on the overlay acts on. */
const CLICKABLE =
  '[data-act],[data-hot],[data-item],[data-help],[data-turn],[data-confirm],[data-choice],' +
  '[data-title],[data-self],[data-skip],[data-pause],[data-next],[data-depart]';
const LIVE = 'role="status" aria-live="polite"';
const BANK_CARD = '"Bank Rules: unlimited coins, ask us."';
const REAL_CARD = '"Real rules: at most 3 new coins a page."';

function row(label: string, content: string): string {
  return `<div class="li-row"><span>${label}</span>${content}</div>`;
}

function dim(text: string): string {
  return `<p class="li-dim">${esc(text)}</p>`;
}

function verdictText(match: 'match' | 'nomatch', next: number): string {
  return match === 'match'
    ? `&#10003; fits page ${next}`
    : `&#10007; page ${next} expects other icons`;
}

/** Number wheels: "drawer" has four, "glass" two. */
const WHEELS = { drawer: 4, glass: 2 } as const;

/** Create the overlay inside container (the HUD). */
export function createLockinView(container: HTMLElement, handlers: LockinViewHandlers): LockinView {
  const root = document.createElement('div');
  root.className = 'li-root';
  root.setAttribute('role', 'application');
  root.setAttribute('aria-label', 'Lock-in: your demo');
  container.append(root);
  container.classList.add('li-open');
  const dials: Record<keyof typeof WHEELS, number[]> = { drawer: [0, 0, 0, 0], glass: [0, 0] };
  let last: ViewModel | null = null;
  let redraw = false;
  // Pictures that arrive while the room is open: draw once more with them.
  useLockinPictures(root, () => {
    if (redraw) return;
    redraw = true;
    queueMicrotask(() => {
      redraw = false;
      if (last && root.isConnected) render(last);
    });
  });

  function wallModel(m: ViewModel): WallModel {
    const s = m.room;
    const onBoard = (['m', 'b', 'c', 'd'] as const).filter(
      (id) => !s.held.includes(`note-${id}`) && s.clip !== id,
    );
    return {
      icons: m.icons,
      lamps: LAMPS.map((lamp) => s.solved[lamp] !== null),
      board: onBoard,
      boxOpen: s.box,
      ropeDown: s.brewed,
      printerFull: !s.held.includes('printed') && s.solved.coins === null,
      glassOpen: s.glass,
      shadrachPage: s.shadrachGave,
      clock: m.clock,
      patterns: {
        you: KEYS.you.print,
        brainorb: KEYS.brainorb.print,
        shadrach: KEYS.shadrach.print,
        captain: KEYS.captain.print,
      },
    };
  }

  /** Grey until its lamp: key gives the east wall colour, ledger the west, coins the south. */
  function colour(m: ViewModel, wall: Wall): boolean {
    const s = m.room;
    // The bank's shortcut lights every lamp, but the room keeps no colour (§5).
    if (Object.values(s.solved).includes('bank')) return false;
    if (wall === 'east') return s.solved.key !== null;
    if (wall === 'west') return s.solved.ledger !== null;
    if (wall === 'south') return s.solved.coins !== null;
    return s.brewed;
  }

  function lampsBar(s: RoomState): string {
    return LAMPS.map((lamp) => {
      const by = s.solved[lamp];
      const mark = by ? '&#10003;' : '&#9675;';
      const who = by === 'bitblitboi' ? 'with BitBlitBoi' : by === 'sandwich' ? 'Sandwich' : by;
      const credit = by && by !== 'self' ? ` · ${who}` : '';
      const text = `${mark} ${lamp.toUpperCase()}${esc(credit)}`;
      return `<span class="li-lamp" data-lit="${by ? 1 : 0}">${text}</span>`;
    }).join('');
  }

  function inventory(m: ViewModel): string {
    const s = m.room;
    const slots: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      const item = s.held[i];
      if (!item) {
        slots.push('<div class="li-slot li-empty"></div>');
        continue;
      }
      let sub = '';
      if (item === 'slip' && s.clip) {
        const by = s.stamp === 'you' ? 'you' : 'BrainOrb';
        sub = `+ ${NOTES[s.clip].label}${s.stamp ? ` · stamped (${by})` : ''}`;
      }
      slots.push(
        `<button type="button" class="li-slot" data-item="${item}" ` +
          `aria-pressed="${m.selected === item}"><span class="li-key">${i + 1}</span>` +
          `${itemIcon(item)}<span class="li-item">${esc(itemLabel(item))}</span>` +
          (sub ? `<span class="li-sub">${esc(sub)}</span>` : '') +
          '</button>',
      );
    }
    let combine = '';
    if (m.selected === 'slip' && s.clip && !s.solved.key) {
      combine = button('Unclip', `data-act="${act({ type: 'detach' })}"`, 'li-small');
    }
    return `<div class="li-inv">${slots.join('')}${combine}</div>`;
  }

  function noteCard(id: NoteId, m: ViewModel): string {
    const s = m.room;
    const note = NOTES[id];
    const gone = s.held.includes(`note-${id}`) || s.clip === id;
    const printed = KEYS[note.printed].print;
    return (
      `<div class="li-note"><b>${esc(note.label)}</b><p>"${esc(note.text)}"</p>` +
      // needs Gigi's release
      '<p class="li-sign">Signed: Captain</p>' +
      row('Pattern printed on it:', printSvg(m.icons, printed, 24)) +
      (gone || s.solved.key
        ? dim(s.solved.key ? 'KEY is green. The board is done.' : 'Not on the board.')
        : button('Take', `data-act="${act({ type: 'examine', target: `note-${id}` })}"`)) +
      '</div>'
    );
  }

  function receipt(label: string, r: RoomState['receipt'], m: ViewModel): string {
    if (!r) return '';
    const pattern = r.against === 'captain' ? KEYS.captain.print : '';
    return (
      `<div class="li-receipt" data-green="${r.green ? 1 : 0}">` +
      `<b>${r.green ? '&#10003; GREEN' : '&#10007; RED'}</b> ${esc(label)}, checked against ` +
      (r.against === 'captain' ? "the captain's card" : 'the pattern on the note') +
      (pattern ? printSvg(m.icons, pattern, 20) : '') +
      '</div>'
    );
  }

  function dialHtml(lock: keyof typeof WHEELS): string {
    const wheels = dials[lock]
      .map(
        (digit, i) =>
          '<div class="li-wheel">' +
          iconButton('up', `data-spin="${lock}:${i}:1" aria-label="Up"`, 'li-small') +
          `<span class="li-digit" tabindex="0" data-wheel="${lock}:${i}">${digit}</span>` +
          iconButton('down', `data-spin="${lock}:${i}:-1" aria-label="Down"`, 'li-small') +
          '</div>',
      )
      .join('');
    const code = dials[lock].join('');
    return (
      `<div class="li-dial">${wheels}</div>` +
      button('Try', `data-act="${act({ type: 'dial', lock, code })}"`)
    );
  }

  function panel(m: ViewModel): string {
    const s = m.room;
    const close = button('Back', 'data-help="back"', 'li-small li-close');
    let body = '';
    switch (m.panel) {
      case 'board': {
        body =
          `<h3>Cork board</h3><div class="li-notes">${(['m', 'b', 'c', 'd'] as const)
            .map((id) => noteCard(id, m))
            .join('')}</div>` +
          // needs Gigi's release
          `<div class="li-note li-running"><b>Running order</b><p>Demo Day Friday at two. ` +
          'Bring adapters.</p><div class="li-row"><span>The captain\'s card:</span>' +
          `${printSvg(m.icons, KEYS.captain.print, 24)}</div></div>`;
        break;
      }
      case 'checker': {
        const note = s.held.find((item) => item.startsWith('note-'));
        const against = (['printed', 'captain'] as const)
          .map((value) =>
            button(
              value === 'captain' ? "Captain's card" : 'Pattern on the note',
              `data-act="${act({ type: 'dial', lock: 'checker', code: value })}" ` +
                `aria-pressed="${s.wheel === value}"`,
            ),
          )
          .join('');
        const checks = [
          note
            ? button(
                `Check ${itemLabel(note)}`,
                `data-act="${act({ type: 'use', item: note, target: 'checker' })}"`,
              )
            : '',
          s.held.includes('slip') && s.clip
            ? button(
                `Check the order on your slip`,
                `data-act="${act({ type: 'use', item: 'slip', target: 'checker' })}"`,
              )
            : '',
        ].join('');
        body =
          '<h3>Verify-o-matic</h3><p>Note and pattern in. Green: the key with this pattern ' +
          'stamped exactly this text.</p>' +
          `<div class="li-row"><span>Check against:</span>${against}</div>` +
          `<div class="li-row">${checks || dim('Bring a note from the cork board.')}</div>` +
          (note ? receipt(itemLabel(note), s.noteReceipt, m) : '') +
          (s.clip ? receipt(`${NOTES[s.clip].label} (on your slip)`, s.receipt, m) : '');
        break;
      }
      case 'drawer':
        body = s.drawer
          ? `<h3>Adapter drawer</h3><p>${esc(T.drawerOpen.text)}</p>`
          : '<h3>Adapter drawer</h3><p>"Code: how many coffees, and when."</p>' +
            dialHtml('drawer');
        break;
      case 'glass':
        body =
          '<h3>The real rule book</h3><p>"At most 3 new coins a page. New coins only on ' +
          'pages 1 to 7."</p>' +
          dim('The lock wants every coin the book will ever hold.') +
          (s.glass || s.solved.coins ? '<p>Open. The card is out.</p>' : dialHtml('glass'));
        break;
      case 'book': {
        const pages = PAGES.map((_, i) => {
          const n = i + 1;
          const page = pageOf(s, n);
          const pressed = s.pressed.includes(n);
          const print = pagePrint(s, n);
          const next = n < 6 ? pageOf(s, n + 1).prev : null;
          const match = pressed && next !== null ? (next === print ? 'match' : 'nomatch') : '';
          const swap =
            n === 3 && s.held.includes('shadrach-page') && !s.solved.ledger
              ? button(
                  "Swap Shadrach's page in",
                  `data-act="${act({ type: 'use', item: 'shadrach-page', target: 'book' })}"`,
                )
              : '';
          return (
            `<div class="li-page" data-match="${match}"><b>Page ${n}</b><p>${esc(page.body)}</p>` +
            row('Page before:', n === 1 ? '<i>first page</i>' : printSvg(m.icons, page.prev, 20)) +
            (pressed
              ? row('Prints:', printSvg(m.icons, print, 20)) +
                (match ? `<p class="li-${match}">${verdictText(match, n + 1)}</p>` : '')
              : button('Press', `data-act="${act({ type: 'press', page: n })}"`)) +
            swap +
            '</div>'
          );
        }).join('');
        body =
          '<h3>The cohort\'s book</h3><p class="li-dim">' +
          "BitBlitBoi's card at the press: " +
          PRESS_EXAMPLES.map(({ text, print }) =>
            `${esc(text)} &#8594; ${esc(iconNames(print))}.`).join(' ') + '</p>' +
          `<div class="li-pages">${pages}</div>` +
          (s.clanker === 'ledger' ? dim(T.clankerBook.text) : '');
        break;
      }
      case 'keywall':
        body =
          '<h3>Key wall</h3>' +
          (['you', 'brainorb', 'shadrach', 'captain'] as const)
            .map((who) => row(esc(KEYS[who].who), printSvg(m.icons, KEYS[who].print, 28)))
            .join('') +
          `<p class="li-dim">${esc(T.keyWall.text)}</p>`;
        break;
      case 'machine': {
        const lit = LAMPS.every((lamp) => s.solved[lamp] !== null);
        body =
          '<h3>Coffee machine</h3>' +
          `<div class="li-lamps">${lampsBar(s)}</div>` +
          `<p>Rule card: ${s.card === 'bank' ? BANK_CARD : REAL_CARD}</p>` +
          (lit && !s.brewed
            ? button('Brew', `data-act="${act({ type: 'brew' })}"`, 'li-primary')
            : '') +
          (s.brewed ? '<p>Coffee brewed. Your cart is ready.</p>'
            : '<p class="li-dim">Pick an item, then click the machine to feed it.</p>');
        break;
      }
      default:
        return '';
    }
    return `<div class="li-panel" role="dialog">${close}${body}</div>`;
  }

  function roomHtml(m: ViewModel): string {
    const index = WALL_ORDER.indexOf(m.wall);
    const label = WALLS[m.wall].map(([, name]) => name).join(' · ');
    const helpDisabled = (on: boolean): string => (on ? '' : 'disabled');
    const solo = button('S · I’ll do it myself', 'data-self="1"');
    const scene =
      '<div class="li-top">' +
      (m.departure ? button(m.departure, 'data-depart="1"', 'li-primary') :
        `<span class="li-clock">${esc(T.clock)} ` +
        `<span class="li-clock-text">${esc(m.clock)}</span></span>`) +
      `<span class="li-lamps">${lampsBar(m.room)}</span>` +
      `<span class="li-wallname">${m.wall.toUpperCase()} WALL</span></div>` +
      `<div class="li-stage" data-colour="${colour(m, m.wall) ? 1 : 0}" ` +
      `data-reveal="${m.reveal ? 1 : 0}" data-selected="${m.selected ? 1 : 0}" ` +
      `title="${esc(label)}">${wallSvg(m.wall, wallModel(m))}`;
    if (m.shot) {
      const { speaker, text, sound, lesson } = m.shot;
      return scene +
        `<div class="li-guest" data-sound="${esc(sound)}">${sandwichMask(sound)}` +
        `<strong>SANDWICH</strong></div><i class="li-impact">${esc(sound)}</i></div>` +
        `<div class="li-bottom li-guest-line"><div ${LIVE}>${bubble({ speaker, text })}` +
        `<div class="li-caption">${esc(lesson)}</div></div><div class="li-help">` +
        button(m.paused ? 'P · Resume' : 'P · Pause', 'data-pause="1"', 'li-primary') +
        button('Enter · Next', 'data-next="1"') + solo +
        button('Space · Skip to coffee', 'data-skip="1"') + '</div></div>' +
        '<div class="li-keys">Esc · Exit and keep progress</div>';
    }
    return (
      scene + '</div>' +
      iconButton('left', 'data-turn="-1" aria-label="Turn left"', 'li-turn li-left') +
      iconButton('right', 'data-turn="1" aria-label="Turn right"', 'li-turn li-right') +
      `<div class="li-lines" data-room="1" ${LIVE}>${roomLines(m)}</div>` +
      (m.toast ? `<div class="li-toast">${bubble(m.toast)}</div>` : '') +
      `<div class="li-bottom">${inventory(m)}<div class="li-help">` +
      button('? Hint', 'data-help="hint"') +
      button('Bit, do it', `data-help="bitblitboi" ${helpDisabled(m.help.bitblitboi)}`) +
      button('Clanker it', `data-help="clanker" ${helpDisabled(m.help.clanker)}`) +
      button('Back', 'data-help="back"') +
      '</div></div>' +
      '<div class="li-keys">A/D turn · click or Tab+E examine · 1-6 item · H hint · ' +
      'hold Space ' +
      `hotspots · Esc back · wall ${index + 1}/4</div>` +
      (m.panel ? panel(m) : '') +
      (m.confirm ? confirmHtml(m.confirm) : '')
    );
  }

  function confirmHtml(c: ConfirmModel): string {
    return (
      `<div class="li-panel li-confirm" role="dialog">${c.lines.map(bubble).join('')}` +
      `<div class="li-row">${c.choices
        .map((label, i) => button(label, `data-confirm="${i}"`, i === 0 ? 'li-primary' : ''))
        .join('')}</div></div>`
    );
  }

  /** The room as the beat panel draws it: in colour, with the show's icons. */
  function beatModel(m: ViewModel, show: ShowModel): WallModel {
    return { ...wallModel(m), icons: show.icons };
  }

  function showHtml(m: ViewModel): string {
    const show = m.show;
    if (!show) return '';
    const result = show.result;
    const screen = result
      ? `<div class="li-stamp" data-stamp="${result.stamp}" ` +
        `data-frame="${stampFrame(result.lines[0].text)}">${esc(result.lines[0].text)}</div>` +
        `<p class="li-zaps">Zaps: ${result.zaps}</p>` +
        result.notes.map((note) => `<p>${esc(note)}</p>`).join('') +
        result.lines
          .slice(1)
          .map((line) => `<p><i>${esc(line.text)}</i></p>`)
          .join('')
      : (show.panel
          ? `<div class="li-screen-panel" data-lines="${show.lines.length}">` +
            `${wallSvg(show.panel, beatModel(m, show))}</div>`
          : `<div class="li-screen-title">PROOF OF COFFEE</div>` +
            printSvg(show.icons, KEYS.you.print, 40)) +
        show.lines
          .map(
            (line) =>
              `<p>${line.speaker ? `<b>${esc(line.speaker)}:</b> ` : ''}${esc(line.text)}</p>`,
          )
          .join('');
    return (
      `<div class="li-top"><span class="li-clock">FRIDAY 14:00 · DEMO DAY</span>` +
      `<span class="li-ticker">${show.ticker.map(esc).join(' · ')}</span>` +
      `<span class="li-zaptotal">Zaps: ${show.zaps}</span></div>` +
      (result
        ? `<div class="li-stage" data-colour="1">${stageSvg('')}` +
          `<div class="li-finale" ${LIVE}><section class="li-summary">${screen}</section>` +
          `<div class="li-goodbye">${show.said.map(bubble).join('')}</div></div></div>`
        : `<div class="li-stage" data-colour="1">${stageSvg(screen)}</div>` +
          `<div class="li-lines" ${LIVE}>${show.said.map(bubble).join('')}</div>`) +
      `<div class="li-bottom li-choices">${show.choices
        .map((label, i) =>
          button(
            label.includes(' · ') ? label : `${i + 1} · ${label}`,
            `data-choice="${i}"`,
            // No highlighted pick where the buttons are a choice: it would give the answer away.
            (result ? i === 1 : show.choices.length === 1) ? 'li-primary' : '',
          ),
        )
        .join('')}</div>`
    );
  }

  function render(m: ViewModel): void {
    last = m;
    const focused =
      document.activeElement instanceof HTMLElement && root.contains(document.activeElement)
        ? (document.activeElement.dataset.wheel ?? null)
        : null;
    let html = `<svg class="li-defs" aria-hidden="true">${svgDefs()}</svg>`;
    if (m.mode === 'title') {
      html +=
        `<div class="li-title" role="dialog" aria-label="Proof of Coffee">` +
        `<div class="li-title-card">${esc(T.title)}</div>` +
        '<div class="li-brief"><strong>Sandwich wants your mouse.</strong>' +
        '<p>The bank locked the coffee cart. Let an agent light the three lamps, ' +
        'or solve the room yourself. You can take back the mouse at any time.</p>' +
        button('E · Watch Sandwich', 'data-title="1"', 'li-primary') +
        button('S · Play it myself', 'data-self="1"') + '</div></div>';
    } else if (m.mode === 'show') html += showHtml(m);
    else html += roomHtml(m);
    root.dataset.mode = m.mode;
    root.innerHTML = html;
    if (focused) root.querySelector<HTMLElement>(`[data-wheel="${focused}"]`)?.focus();
  }

  function spinWheel(lock: keyof typeof WHEELS, i: number, step: number): void {
    const digits = dials[lock];
    digits[i] = (((digits[i] + step) % 10) + 10) % 10;
    if (last) render(last);
    root.querySelector<HTMLElement>(`[data-wheel="${lock}:${i}"]`)?.focus();
  }

  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    event.stopPropagation();
    const spin = target.closest<HTMLElement>('[data-spin]')?.dataset.spin;
    if (spin) {
      const [lock, i, step] = spin.split(':');
      spinWheel(lock as keyof typeof WHEELS, Number(i), Number(step));
      return;
    }
    const el = target.closest<HTMLElement>(CLICKABLE);
    if (!el || (el instanceof HTMLButtonElement && el.disabled)) return;
    const d = el.dataset;
    if (d.self) handlers.onSelf();
    else if (d.skip) handlers.onSkip();
    else if (d.pause) handlers.onPause();
    else if (d.next) handlers.onNext();
    else if (d.depart) handlers.onDepart();
    else if (last?.shot) return;
    else if (d.act) handlers.onAct(JSON.parse(d.act) as Action);
    else if (d.hot) handlers.onHot(d.hot as HotspotId);
    else if (d.item) handlers.onItem(d.item as ItemId);
    else if (d.help) handlers.onHelp(d.help as 'hint' | 'bitblitboi' | 'clanker' | 'back');
    else if (d.turn) handlers.onTurn(d.turn === '1' ? 1 : -1);
    else if (d.confirm) handlers.onConfirm(Number(d.confirm));
    else if (d.choice) handlers.onChoice(Number(d.choice));
    else if (d.title) handlers.onTitle();
  });
  root.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.onHelp('back');
  });
  root.addEventListener('wheel', (event) => {
    const wheel = (event.target as Element | null)?.closest<HTMLElement>('[data-wheel]')?.dataset
      .wheel;
    if (!wheel) return;
    event.preventDefault();
    const [lock, i] = wheel.split(':');
    spinWheel(lock as keyof typeof WHEELS, Number(i), event.deltaY < 0 ? 1 : -1);
  });

  return {
    root,
    render,
    spin(step: number): boolean {
      const wheel = (document.activeElement as HTMLElement | null)?.dataset?.wheel;
      if (!wheel || !root.contains(document.activeElement)) return false;
      const [lock, i] = wheel.split(':');
      spinWheel(lock as keyof typeof WHEELS, Number(i), step);
      return true;
    },
    dispose(): void {
      container.classList.remove('li-open');
      root.remove();
    },
  };
}
