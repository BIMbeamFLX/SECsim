/**
 * The score of the intro: "WEBFIVEFOURTHREETWOONE" by Zazawowow (src/audio/theme.data.ts) on
 * the shots of shots.ts. Track times come from its energy curve (docs/INTRO.md, section
 * "Score"): bass breaks at 21 to 22 s, the hardest hit of the track at 98 s, a breakdown from 119
 * to 126 s, bass back at 212 s, the final section from 238 s, a hard end at 248.5 s.
 *
 * The intro runs about 7 minutes and the track 4:09, so it plays twice in parts, never as a loop:
 * muffled through the grey office into the drop on the bridge, on through packing and boarding,
 * out for the reading of the zine and the cabin games, back at the window over the island, its
 * final section on the touchdown, faded out before the baggage hall so the handover is quiet.
 */
import type { ScoreCue } from './engine/score';

export const INTRO_SCORE: readonly ScoreCue[] = [
  {
    shot: 's02',
    atS: 0.7,
    trackS: 0,
    level: 0.5,
    lowpassHz: 650,
    fadeS: 3,
    note: 'Grey office: the theme as if through the wall, muffled and quiet.',
  },
  {
    shot: 's09c',
    trackS: 93.5,
    level: 0.62,
    lowpassHz: 1100,
    fadeS: 2.5,
    sync: true,
    note:
      'The zine cover: the wall gets thinner. Waits at the phone and the zine page let the ' +
      'track run ahead; the sync hides under the page turn and the muffle, not at the drop.',
  },
  {
    shot: 't10',
    trackS: 97,
    level: 0.95,
    fadeS: 1,
    sync: true,
    note: 'The bridge into 3D: the hardest hit of the track (98 s) lands on the WHOOSH at 1 s.',
  },
  {
    shot: 's11',
    level: 0.6,
    fadeS: 2,
    note: 'Boarding: under the gate talk; the breakdown at 119 s meets the gate.',
  },
  {
    shot: 'z0',
    level: 0,
    fadeS: 4,
    note: 'The zine is read in quiet; the cabin games keep their own sounds.',
  },
  {
    shot: 's14',
    trackS: 209.5,
    level: 0.8,
    fadeS: 2.5,
    sync: true,
    note: 'Local time: back at the window, bass returns at 212 s as the island shows.',
  },
  {
    shot: 's15',
    level: 0.95,
    fadeS: 2,
    note: 'A pirate ship? Full level over the island.',
  },
  {
    shot: 's16',
    trackS: 228,
    level: 0.95,
    fadeS: 1,
    sync: true,
    note:
      'Crosswind: a hold over the island (world loading) let the track run ahead; the cut back ' +
      'into the cabin hides the sync, so the final section is still there for the touchdown.',
  },
  {
    shot: 's18',
    trackS: 238,
    level: 1,
    fadeS: 0.5,
    sync: true,
    note: 'Touchdown on the final section (238 s).',
  },
  {
    shot: 's19',
    atS: 3.5,
    level: 0,
    fadeS: 3.5,
    note: 'The clap: fade out before the hard end of the track; the baggage hall is quiet.',
  },
];
