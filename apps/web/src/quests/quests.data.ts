/**
 * Every quest of the game as data, in the order the main cursor walks them. Week 1 is the story
 * chain of src/objectives/data.ts cut into quests, plus its Demo Day (the show of the lock-in).
 * Weeks 2 to 6 have one quest each so far: the Demo Day, ended by the week's phone game. Change
 * the progression here, not in the log (log.ts).
 *
 * Only what the code can play today is listed. Titles and log sentences of weeks 2 to 6 are
 * read from MISSIONS, so they cannot drift. The levada game (MISSIONS[0]) ends no week.
 */
import { MISSIONS } from '../missions/rules';
import type { QuestDef, Week } from './types';

/** The Demo Day of a week that ends with its phone game; it follows the Demo Day before. */
function phoneDemoDay(week: Exclude<Week, 1>): QuestDef {
  const mission = MISSIONS[week - 1];
  return {
    id: `demo-w${week}`,
    week,
    day: 'friday',
    kind: 'main',
    giver: null,
    title: mission.title,
    steps: [`demo-w${week}`],
    endsOn: { kind: 'phone-game', week },
    opens: `phone:${week}`,
    understand: mission.result,
    requires: [`demo-w${week - 1}`],
  };
}

/** The quests in cursor order. */
export const QUESTS: readonly QuestDef[] = [
  {
    id: 'sunday',
    week: 1,
    day: 'sunday',
    kind: 'main',
    giver: null,
    title: 'Sunday',
    steps: ['ride-to-flat', 'catch-key', 'dinner', 'sleep'],
    endsOn: { kind: 'step' },
  },
  {
    id: 'walk',
    week: 1,
    day: 'monday',
    kind: 'main',
    // BrainOrb names the Walk at dinner.
    giver: 'brainorb',
    // Named for what happens there until the Walk is built; the id stays, so saves stay valid.
    title: 'Meet at the Lido',
    steps: ['walk-lido'],
    endsOn: { kind: 'step' },
  },
  {
    id: 'welcome-match',
    week: 1,
    day: 'monday',
    kind: 'main',
    giver: 'pablo',
    title: 'Beat Pablo once',
    steps: ['go-to-cowork', 'play-match'],
    endsOn: { kind: 'collectible', id: 'meshtastic' },
    opens: 'pingpong',
    // The line of the match's result card (welcomeNote in src/minigames/pingpong/welcome.ts).
    shortcut: { by: 'LGTM', line: 'LGTM won it. LGTM says it is yours. LGTM is often wrong.' },
    reward: 'meshtastic',
  },
  {
    id: 'pitch',
    week: 1,
    day: 'monday',
    kind: 'main',
    giver: 'pablo',
    title: "Hear Mapsky's pitch",
    steps: ['hear-pitch'],
    endsOn: { kind: 'talk', id: 'pitch' },
    opens: 'talk:pitch',
  },
  {
    id: 'lock-in',
    week: 1,
    day: 'monday',
    kind: 'main',
    giver: null,
    title: 'Lock in: your demo',
    steps: ['lock-in'],
    endsOn: { kind: 'collectible', id: 'bitcoin-node' },
    opens: 'lockin',
    reward: 'bitcoin-node',
  },
  {
    // Week 1 ends when the demo is shown in the annex, not on the phone.
    id: 'demo-w1',
    week: 1,
    day: 'friday',
    kind: 'main',
    giver: null,
    title: 'Demo Day',
    steps: ['demo-w1'],
    endsOn: { kind: 'show' },
    opens: 'lockin',
    requires: ['lock-in'],
  },
  phoneDemoDay(2),
  phoneDemoDay(3),
  phoneDemoDay(4),
  phoneDemoDay(5),
  phoneDemoDay(6),
];
