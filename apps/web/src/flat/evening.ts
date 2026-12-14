import type { Day } from '../calendar/days';

/** Only the six homecoming objectives can start the kitchen scene. */
export const NIGHTS = new Map<string, Day>([
  ['sleep', 'sunday'], ['sleep-mon', 'monday'], ['sleep-tue', 'tuesday'],
  ['sleep-wed', 'wednesday'], ['sleep-thu', 'thursday'], ['bedside-notes', 'friday'],
]);

type Script = readonly [string, string, string, string, string, string, string, string, string];

/** Same kitchen, one patch a night. The last line stays until the player heads to bed. */
export const PONCHA: Record<Day, Script> = {
  sunday: [
    'BRAINORB · We built a poncha bot. It always serves the cook first.',
    'YOU · LGTM, squeeze gently.',
    'FRANCHOVY · My glass just sneezed.',
    'LGTM · What shall I call the bug?',
    'YOU · Saúde.',
    'BRAINORB · We need a button to stop it. Can you wire this doorbell?',
    'YOU · Like that?',
    'FRANCHOVY · The neighbours just buzzed us in.',
    'LGTM · Welcome to the building. You are already in the building.',
  ],
  monday: [
    'BRAINORB · I gave the bot the bakery’s payment code. My glass is the till.',
    'LGTM · Sending one lime.',
    'LGTM · Delivery timed out. Retry?',
    'YOU · BrainOrb, is that a lime in your glass?',
    'BRAINORB · Yes. Last time I pressed retry we had to repaint.',
    'FRANCHOVY · I found a lime in the bathroom on Thursday.',
    'BRAINORB · That’s the first one. It arrived eventually.',
    'YOU · We need a receipt for each lime.',
    'LGTM · Receipt ready. Please insert another lime for postage.',
  ],
  tuesday: [
    'FRANCHOVY · I asked for a twist on top. Keep an eye on that whisk.',
    'LGTM · Trying on the lime.',
    'YOU · Is the whisk wearing a hat?',
    'BRAINORB · It’s asked me to take a picture.',
    'LGTM · For my job application. The sardine tin needs a night shift.',
    'YOU · Can we wire its little light to the doorbell?',
    'FRANCHOVY · Green for “come in”. Orange for “bring coffee”.',
    'BRAINORB · Why’s it blinking both?',
    'LGTM · There are nine people outside. One of them is a kettle.',
  ],
  wednesday: [
    'BRAINORB · Shadrach says peer-to-peer. From his glass to mine.',
    'LGTM · Looking for a peer.',
    'FRANCHOVY · Mine! … Oh.',
    'BRAINORB · Direct delivery. No server required.',
    'YOU · I just served. I’d quite like my lime back.',
    'FRANCHOVY · The tin sent us a note at six. “I am absolutely a sardine.”',
    'BRAINORB · The signature checked out.',
    'YOU · And?',
    'FRANCHOVY · I opened it. Two wires and a very surprised moth.',
  ],
  thursday: [
    'FRANCHOVY · The bot works at FIAT LUX now. Guess who collects the fee.',
    'LGTM · Now serving ticket 9999.',
    'BRAINORB · Hey! That was my lime.',
    'LGTM · You accepted a variable rate.',
    'FRANCHOVY · It varies. Sometimes I get his chair.',
    'YOU · Why’s the doorbell taped down?',
    'BRAINORB · I asked for a loan. It’s keeping a finger as collateral.',
    'FRANCHOVY · You don’t have fingers.',
    'BRAINORB · Precisely. Could you get the door?',
  ],
  friday: [
    'BRAINORB · Last patch. Clear both glasses. Park on the whisk.',
    'LGTM · Saving time.',
    'FRANCHOVY · There goes my lime.',
    'BRAINORB · You know, it’s never been this quiet.',
    'YOU · Two taps on a mug. You can hear them from here.',
    'FRANCHOVY · You could just ring the bell.',
    'YOU · Two taps mean someone has time for you.',
    'LGTM · I can save you ten minutes if you all go straight to bed.',
    'YOU · Give them back. We were using those.',
  ],
};

/** The after-hours bag appears only if the player picked the third basket at the stall. */
export function ponchaLines(day: Day, ofen = false): Script {
  if (day !== 'tuesday' || !ofen) return PONCHA[day];
  const [invite, start, splash, camera, job] = PONCHA.tuesday;
  return [
    invite, start, splash, camera, job,
    'FRANCHOVY · You bought the Ofen! Anyone fancy a smoke on the balcony?',
    'LGTM · Ofen means oven. Preheating.',
    'BRAINORB · Did that clanker just turn the kitchen light on?',
    'LGTM · Yes. I’m baked. The lasagne is still frozen.',
  ];
}

export const LINE_AT = [0, 3.5, 7.8, 11.9, 16.1, 20.4, 24.6, 29] as const;
