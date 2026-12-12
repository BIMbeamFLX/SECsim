/** The shooting draft and the game have separate sources. Join them by stable scene numbers. */
export const SCRIPT = 'docs/W1-SCREENPLAY.md';

interface Stage {
  day: string;
  refs: string[];
  extra?: string[];
  review: string;
}

export const STAGES: Record<string, Stage> = {
  '01': {
    day: 'Intro · Office',
    refs: ['intro:card', 'intro:office', 'intro:hold', 'intro:mg1', 'intro:phone', 'intro:zine'],
    extra: ['cinematic/script/quotes.ts'],
    review: 'Watch the ledger. Who owns the last second when the office opens?',
  },
  '02': {
    day: 'Intro · Flight',
    refs: ['intro:pack', 'intro:cabin', 'intro:sky', 'intro:mg4', 'intro:arrival', 'intro:mg5', 'intro:ui'],
    extra: ['cinematic/extras.data.ts'],
    review: 'Check the clap in the cabin and the pause on the first view of the bay.',
  },
  '03': {
    day: 'Sunday · Move-in',
    refs: ['obj:ride-to-flat', 'obj:catch-key', 'obj:dinner', 'obj:sleep'],
    extra: ['flat/home.data.ts', 'flat/lines.data.ts'],
    review: 'Read the apartment banter alongside dinner. Does the party still work if you skip the laptops?',
  },
  '04': {
    day: 'Monday · Kick-off',
    refs: ['obj:go-to-cowork', 'obj:hear-kickoff', 'talk:kickoff', 'obj:to-lido', 'obj:rent-kick', 'obj:follow-rabbit'],
    extra: ['walk/walk.data.ts'],
    review: 'Try each bakery voucher choice. Keep the original talk locked. Check the 500 sat rental.',
  },
  '05': {
    day: 'Monday · Câmara',
    refs: ['obj:follow-smoke', 'obj:pay-poncha', 'obj:taxi-home', 'obj:sleep-mon'],
    extra: ['barbecue/barbecue.data.ts', 'taxi/talk.data.ts'],
    review: 'Does the group photo lead back to the ten minutes promised for Friday?',
  },
  '06': {
    day: 'Tuesday · Market',
    refs: ['script:apps/web/src/week1/heist/market-relay.data.ts', 'obj:market-coffee', 'obj:sleep-tue'],
    extra: ['week1/heist/lines.data.ts'],
    review: 'The game adds two mesh hops after the order. Check the cargo box and nephew replies.',
  },
  '07': {
    day: 'Wednesday · Harbour',
    refs: ['obj:notices-0600', 'obj:harbour-crate', 'obj:sleep-wed'],
    extra: ['week1/heist/lines.data.ts'],
    review: 'Check both codes and the helper paths. Keep the shipping notice under its release gate.',
  },
  '08': {
    day: 'Thursday · Bank',
    refs: ['obj:bank-ticket', 'obj:sleep-thu'],
    extra: ['week1/heist/lines.data.ts'],
    review: 'Check lunch and the immediate exit. Do the beans, adapter and ticket pay off tomorrow?',
  },
  '09': {
    day: 'Friday · Demo',
    refs: ['obj:lock-in', 'obj:play-match', 'obj:demo-w1'],
    extra: ['lockin/rooms/w1.words.ts'],
    review: 'Brew in the annex. Win the courtyard match. Does the show use the same coffee machine?',
  },
  '10': {
    day: 'Friday · Evening',
    refs: ['obj:bbq-friday', 'obj:bedside-notes', 'obj:week-end'],
    extra: ['week1/friday/lines.data.ts', 'week1/heist/lines.data.ts', 'week1/friday/endcard/lines.data.ts'],
    review: 'Compare three clock pairs. Check the voucher count and who joined the call.',
  },
};

export interface Scene {
  id: string;
  title: string;
  body: string;
  start: number;
  end: number;
}

/** Keep all separators, the preface and the production table outside the scene bodies. */
export function scenes(source: string): Scene[] {
  const headings = [...source.matchAll(/^##[ \t]+(.+?)\r?$/gm)];
  const ids = Object.keys(STAGES).sort();
  if (headings.length !== ids.length + 1 || headings.at(-1)?.[1].trim() !== 'Production handoff') {
    throw new Error('Expected ten numbered scenes and the production handoff. Check the full draft.');
  }
  return ids.map((id, i) => {
    const heading = headings[i];
    const title = /^(\d{2}) · (.+)$/.exec(heading[1]);
    if (!title || title[1] !== id) throw new Error('Check the heading for scene ' + id + ' in the full draft.');
    const from = heading.index! + heading[0].length;
    const raw = source.slice(from, headings[i + 1].index);
    const body = raw.trim();
    if (!body) throw new Error('Scene ' + id + ' is empty. Check the full draft.');
    const start = from + raw.indexOf(body);
    return { id, title: title[2], body, start, end: start + body.length };
  });
}

/** Rebase edits to different scenes, but never silently replace another writer's scene. */
export function reviseScene(source: string, id: string, original: string, draft: string): string {
  const scene = scenes(source).find(s => s.id === id);
  if (!scene || scene.body !== original) {
    throw new Error('This scene changed. Copy your edits, then discard and reload before merging them.');
  }
  if (!draft.trim() || /^ {0,3}#{1,2}(?:\s|$)/m.test(draft)) {
    throw new Error('Keep the scene body non-empty. Use ### or deeper for subheadings.');
  }
  const text = draft.trim().replace(/\r?\n/g, source.includes('\r\n') ? '\r\n' : '\n');
  return source.slice(0, scene.start) + text + source.slice(scene.end);
}

/** Use the location as a subheading without changing the editable source. */
export function sceneText(scene: Scene): { place: string; body: string } {
  const heading = /^\*\*([^*\r\n]+)\*\*[ \t]*\r?\n\s*/.exec(scene.body);
  return heading
    ? { place: heading[1], body: scene.body.slice(heading[0].length) }
    : { place: STAGES[scene.id].day, body: scene.body };
}
