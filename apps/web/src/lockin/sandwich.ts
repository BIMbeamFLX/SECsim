import type { Action, HotspotId, ItemId, RoomState, Wall } from './engine';
import { CODES } from './rooms/w1';

export interface Shot {
  wall: Wall;
  seconds: number;
  sound: string;
  speaker: string;
  text: string;
  lesson: string;
  actions: Action[];
}

const use = (item: ItemId, target: HotspotId): Action => ({
  type: 'use', item, target, by: 'sandwich',
});

/** A run through the same controls as the player. Each cut can be saved and resumed. */
export function takeover(room: RoomState): Shot[] {
  if (room.brewed) return [];
  const shots: Shot[] = [];
  function cut(wall: Wall, sound: string, speaker: string, text: string,
    lesson: string, ...actions: Action[]) {
    // The joke and its explanation share the frame. The last cut just runs the brew action.
    const seconds = text ? Math.max(3, 0.8 + (text.length + lesson.length) / 21) : 0;
    shots.push({ wall, seconds, sound, speaker, text, lesson, actions });
  }
  cut('north', 'WHOOOSH', 'YOU', 'Which button do I… Hey! My mouse!',
    'Sandwich has the mouse. Watch the three lamps above.');
  if (!room.box) cut('west', 'CLACK', 'SANDWICH', 'Fob. Box. Slip.',
    'Your fob unlocks your box. Inside is a blank payment slip.', use('fob', 'box-you'));
  if (!room.solved.key) {
    cut('east', 'THWACK', 'SANDWICH', 'Check D against the captain’s card.',
      'Order D matches the captain’s signature. The order is for 21 coffees.',
      { type: 'examine', target: 'note-d' },
      { type: 'combine', a: 'note-d', b: 'slip' },
      { type: 'dial', lock: 'checker', code: 'captain' },
      use('slip', 'checker'));
    cut('north', 'STAMP', 'YOU', 'That was my thumb.',
      'KEY · Your fob signs this exact payment. Change the amount and the seal fails.',
      { type: 'combine', a: 'fob', b: 'slip' }, use('slip', 'machine'));
  }
  if (!room.solved.ledger) {
    cut('west', 'FLIP', 'SHADRACH', 'Page three. Take my copy.',
      'LEDGER · The bank rewrote page three. The spare copy fits the next page.',
      { type: 'press', page: 3 }, { type: 'examine', target: 'shadrach' },
      use('shadrach-page', 'book'));
  }
  if (!room.solved.coins) {
    cut('south', 'CLICK', 'SANDWICH', 'Real rules in.',
      'The machine now checks each page. At most three new coins per page.',
      { type: 'dial', lock: 'glass', code: CODES.glass }, use('real-card', 'machine'));
    cut('north', 'PTOOEY', 'YOU', 'It spat out a thousand coins!',
      'COINS · The bank printed 1,000. Your node rejected the page.',
      { type: 'examine', target: 'printer' }, use('printed', 'machine'));
  }
  cut('north', 'PSSSHT', 'YOU', 'Who ordered espresso in your sunglasses?',
    'Three green lights. The coffee machine accepts your payment.');
  cut('north', '', 'SANDWICH', 'It’s a agent.', 'You have your mouse back. It smells of espresso.');
  cut('north', '', '', '', '', { type: 'brew' });
  return shots;
}

/** A comic version of npc/napfather's club mask. The mouse cable tows him into frame. */
export function sandwichMask(sound: string): string {
  const spill = sound === 'PSSSHT' || !sound;
  return `<svg viewBox="0 0 260 225" aria-hidden="true" fill="#ffdda0" stroke="#191329"
    stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M15 230Q21 165 96 163T203 230" fill="#292639"/>
    <path d="M69 175L102 215 131 175M86 177L102 202 117 177" fill="#ffae35"/>
    <g transform="rotate(-8 102 109)">
      <path d="M46 167V92Q13 34 112 43Q210 31 181 89V167Z" fill="#b65f26"/>
      <path d="M43 97L185 92 177 158 156 176 145 156 116 169 34 157Z" fill="#ffb922"/>
      <path d="M183 100Q206 117 186 131Q204 154 163 163V97Z" fill="#89bf3d"/>
      <path d="M126 59L164 9" stroke="#e28c26"/>
      <ellipse cx="151" cy="24" rx="17" ry="12" fill="#95b832"/>
      <circle cx="160" cy="24" r="5" fill="#ef4325" stroke-width="2"/>
      <path d="M26 157V88Q-5 29 94 42Q199 29 165 88V157Q165 171 148 171H40Q26 171 26 157Z"
        fill="#c36823"/>
      <path d="M37 159V84Q11 41 95 54Q181 41 154 84V159Z" stroke="none"/>
      <path d="M25 85H173" stroke-width="10"/>
      <path d="M29 79H92Q96 122 62 122T29 79ZM98 79H161Q161 122 130 122T98 79Z"
        fill="#191329" stroke="#ffae35"/>
      <path d="M40 95L49 86M47 101L62 86M110 95L119 86M117 101L132 86" stroke="#89ebf8"/>
      <path d="M68 134Q103 145 127 128Q100 168 68 134Z" fill="white"/>
      ${spill ? `<path class="li-spill" d="M39 110Q60 76 89 100V124Q81 143 78 111
        Q54 135 39 110M101 97Q135 74 156 106Q149 123 135 114V141Q129 151 125 114Q113 122 101 97Z"
        fill="#864527" stroke="#d99247" stroke-width="3"/>` : ''}
    </g>
    <path d="M211 145C270 86 166 55 248 38S338 105 404 3" fill="none"/>
    <g transform="rotate(19 210 170)">
      <rect x="181" y="126" width="49" height="75" rx="22" fill="#ede8d9"/>
      <path d="M205 126V152M183 154H228M171 193Q153 153 170 156L189 172
        Q223 126 238 154Q257 168 236 194L202 227H152Z" fill="#fff5d6"/>
    </g>
  </svg>`;
}
