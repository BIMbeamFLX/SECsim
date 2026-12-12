import { readStored, type StorageLike, writeStored } from '../collectibles/store';
import { OBJECTIVES } from '../objectives/data';
import type { W1Flags } from './flags';

const KEY = 'secsim.messages.v1';
type Status = 'new' | 'read' | 'replied';
interface Message {
  step: string;
  from: 'Scarf' | 'BrainOrb' | 'Franchovy' | 'Shadrach' | 'Jin' | 'LGTM' | 'Fátima';
  note?: boolean;
  text: string;
  reply?: [you: string, answer: string];
}

/** One message per trigger. Branches refer only to choices made before that step. */
function letters(flags: Pick<W1Flags, 'has'>): Message[] {
  return [
    {
      step: 'catch-key', from: 'Scarf',
      text: 'Made it? Your mug is still here. I gave it your window seat.',
      reply: ['How’s the view?', 'It’s looking down on the interns.'],
    },
    {
      step: 'dinner', from: 'LGTM', note: true,
      text: 'First night in Funchal. The new flatmate passed the human test. They said “ow”.',
      reply: ['You dropped a fork on me.', 'I have removed forks from the test suite.'],
    },
    {
      step: 'sleep', from: 'Franchovy',
      text: 'Taxi from Monday. Get off by a road, press P, pick a number. Tó takes sats.',
      reply: ['Can he pick me up at the flat?', 'Yes. The car. The boat charges by the wave.'],
    },
    {
      step: 'go-to-cowork', from: 'BrainOrb',
      text: 'LGTM set four alarms. Found three. If your bag starts vibrating, call me.',
    },
    {
      step: 'hear-kickoff', from: 'Franchovy',
      text: flags.has('bolo-retry')
        ? 'Two bolos? Keep the receipt. I’ll take care of the spare.'
        : 'Keep that bakery receipt. It’s the only proof you were up before nine.',
    },
    {
      step: 'to-lido', from: 'Scarf',
      text: flags.has('coffee-invite-bot')
        ? 'LGTM sent our private coffee invite to payroll. They asked if it’s billable.'
        : 'Friday coffee is in my diary. I drew two little mugs in the margin.',
      reply: ['Save me a seat.', 'Your mug is already in it.'],
    },
    {
      step: 'rent-kick', from: 'Shadrach', note: true,
      text: 'I put a tracker on the rabbit. I now have a live map of the underside of a bench.',
      reply: ['Where’s the rabbit?', 'Reading this over your shoulder.'],
    },
    {
      step: 'follow-rabbit', from: 'LGTM', note: true,
      text: 'Today’s build. One bell on a scooter. One signed note per ring. The rabbit has muted me.',
    },
    {
      step: 'follow-smoke', from: 'Franchovy', note: true,
      text: 'Look for smoke above the fishing boats. If you can see the grill, the wind has changed.',
      reply: ['Are we late?', 'You’re just in time to hold the plate.'],
    },
    {
      step: 'pay-poncha', from: 'Jin', note: true,
      text: 'I gave the old bell a relay. Somewhere in Funchal a door just said “gm”.',
    },
    {
      step: 'taxi-home', from: 'BrainOrb',
      text: flags.has('poncha-story')
        ? 'You paid for poncha with a story? LGTM wants to know the exchange rate.'
        : 'Zé gave me the poncha recipe. Step one is “get a bigger lemon”.',
    },
    {
      step: 'sleep-mon', from: 'LGTM', note: true,
      text: 'Tonight’s Nostr experiment. Send the same signed note to two relays. Unplug one.',
      reply: ['I still see your note.', 'Good. Does anyone know which plug was the freezer?'],
    },
    {
      step: 'market-coffee', from: 'Franchovy',
      text: 'Juros left a trail to the market. Look under the flowers for a sardine tin.',
      reply: ['Is there lunch in it?', 'There’s a blinking light. I’d give it a minute.'],
    },
    {
      step: 'sleep-tue', from: 'Scarf',
      text: 'The tin and the bakery both disagree with your phone? Put the slips together.',
    },
    {
      step: 'notices-0600', from: 'Fátima', note: true,
      text: flags.has('ofen')
        ? 'Your kitchen sent a temperature reading to my flowers. The basil wants to come over.'
        : flags.has('coffee-box')
          ? 'Your scooter dropped off a note on its way past. First time a parcel waved back.'
          : 'My nephew delivered the coffee. His shoes have better range than my sardine tin.',
      reply: ['How’s the tin?', 'Still sealed. Wish I could say the same for the coffee.'],
    },
    {
      step: 'harbour-crate', from: 'BrainOrb',
      text: 'Fine. I faked the notice. Can we still play on Friday?',
      reply: ['Only if you bring the ball.', 'I’ve just ordered one. Singular. I checked.'],
    },
    {
      step: 'sleep-wed', from: 'Shadrach', note: true,
      text: flags.has('adapters-bica')
        ? 'One coffee for a spare code. I finally got paid for carrying two copies of everything.'
        : 'Our little bell just got its first reply. No profile, no picture. Six fathoms of cable.',
      reply: ['Did you answer?', 'Twice. Habit.'],
    },
    {
      step: 'bank-ticket', from: 'Franchovy',
      text: 'FIAT LUX? Take a number and a book.',
      reply: ['A long book?', 'Bring the author. You’ll have time for questions.'],
    },
    {
      step: 'sleep-thu', from: 'Franchovy', note: true,
      text: flags.has('bank-swap')
        ? 'Graça sent a receipt for the fee on the fee. We’re framing it over the tip jar.'
        : 'The bank bell still works after hours. Its entire staff has been a spring since 1987.',
      reply: ['Can we borrow it?', 'Jin’s already got it talking to the kettle.'],
    },
    {
      step: 'lock-in', from: 'BrainOrb',
      text: 'The annex is an escape room now. Someone locked the coffee inside.',
    },
    {
      step: 'play-match', from: 'Franchovy',
      text: 'The coffee escaped. My good teaspoon is still missing.',
    },
    {
      step: 'demo-w1', from: 'Jin', note: true,
      text: 'The bell is live. Two taps send “coffee?” to both relays. One tap back lights the kitchen.',
      reply: ['Tap tap.', 'One tap back. Nine doors just opened in the Old Town.'],
    },
    {
      step: 'bbq-friday', from: 'Scarf',
      text: flags.has('coffee-invite-bot')
        ? 'I found a quiet spot for our call. The printer is on mute.'
        : 'Kettle’s on. Two taps from me, one from you. Just like the old desk.',
    },
    {
      step: 'bedside-notes', from: 'Scarf',
      text: 'So you spent the week 21 seconds in the future. How was it?',
      reply: ['Missed you by 21 seconds.', 'Ten minutes together tomorrow? Same mugs.'],
    },
  ];
}

/** Keep only delivery and reply state. The story supplies the actual words. */
function load(storage: StorageLike | null): Map<string, Status> {
  const saved = new Map<string, Status>();
  try {
    const raw = JSON.parse(readStored(KEY, storage) ?? '{}');
    for (const [id, status] of Object.entries(raw)) {
      if (status === 'new' || status === 'read' || status === 'replied') saved.set(id, status);
    }
  } catch { /* Unreadable storage is a fresh inbox. */ }
  return saved;
}

/** Local story messages, independent of quest progress and the two bedside seals. */
export function createInbox(flags: Pick<W1Flags, 'has'>, storage: StorageLike | null) {
  const saved = new Map<string, Status>();
  // A second game tab can have opened or answered a message since the last objective.
  function refresh(): void {
    for (const [step, status] of load(storage)) {
      const previous = saved.get(step);
      if (!previous || previous === 'new' || status === 'replied') saved.set(step, status);
    }
  }
  function save(): void {
    writeStored(KEY, JSON.stringify(Object.fromEntries(saved)), storage);
  }
  let visible: (Message & { day: string })[] = [];
  let pending: Message | null = null;

  return {
    start(step: string): void {
      const at = OBJECTIVES.findIndex((goal) => goal.id === step);
      if (at < 0) return;
      refresh();
      const mail = letters(flags);
      let changed = false;
      visible = [];
      for (const goal of OBJECTIVES.slice(0, at + 1)) {
        const message = mail.find((item) => item.step === goal.id);
        if (!message || !goal.day) continue;
        visible.unshift({ ...message, day: goal.day });
        if (saved.has(goal.id)) continue;
        // A jump or an older save restores history quietly. Only today's arrival pings.
        saved.set(goal.id, goal.id === step ? 'new' : 'read');
        if (goal.id === step) pending = message;
        changed = true;
      }
      if (pending && (saved.get(pending.step) !== 'new' ||
          !visible.some((item) => item.step === pending?.step))) pending = null;
      if (changed) save();
    },
    unread: (): number =>
      visible.reduce((n, item) => n + Number(saved.get(item.step) === 'new'), 0),
    preview: (): { from: string; text: string } | null =>
      pending && {
        from: pending.note ? pending.from + ' · Nostr' : pending.from, text: pending.text,
      },
    dismiss(): void { pending = null; },
    open() {
      refresh();
      pending = null;
      const rows = visible.map((item) => {
        const status = saved.get(item.step);
        if (status === 'new') saved.set(item.step, 'read');
        return { ...item, status };
      });
      if (rows.some((row) => row.status === 'new')) save();
      return rows;
    },
    reply(step: string): boolean {
      refresh();
      if (!visible.find((item) => item.step === step)?.reply || saved.get(step) !== 'read') {
        return false;
      }
      saved.set(step, 'replied');
      save();
      return true;
    },
  };
}
