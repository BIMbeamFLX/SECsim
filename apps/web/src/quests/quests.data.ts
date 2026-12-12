/**
 * Every quest of the game as data, in the order the main cursor walks them. Week 1 is the story
 * chain of src/objectives cut into quests (week1.data.ts), with its Demo Day, the show of the
 * lock-in. Weeks 2 to 6 have one quest each so far: the Demo Day, ended by the week's phone
 * game. Change the progression here, not in the log (log.ts).
 *
 * Only what the code can play today is listed. Titles and log sentences of weeks 2 to 6 are
 * read from MISSIONS, so they cannot drift. The levada game (MISSIONS[0]) ends no week.
 */
import { MISSIONS } from '../missions/rules';
import type { QuestDef, Week } from './types';
import { WEEK1_QUESTS } from './week1.data';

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
  ...WEEK1_QUESTS,
  phoneDemoDay(2),
  phoneDemoDay(3),
  phoneDemoDay(4),
  phoneDemoDay(5),
  phoneDemoDay(6),
];
