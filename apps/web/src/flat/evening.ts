import type { Day } from '../calendar/days';

/** Only the six homecoming objectives can start the kitchen scene. */
export const NIGHTS = new Map<string, Day>([
  ['sleep', 'sunday'], ['sleep-mon', 'monday'], ['sleep-tue', 'tuesday'],
  ['sleep-wed', 'wednesday'], ['sleep-thu', 'thursday'], ['bedside-notes', 'friday'],
]);

type Script = readonly [invitation: string, start: string, splash: string, reply: string, toast: string];

/** Same kitchen, one patch a night. Leave time for the lime to land before the punchline. */
export const PONCHA: Record<Day, Script> = {
  sunday: [
    'BRAINORB · We built a poncha bot. You get to name the first bug.',
    'YOU · LGTM, squeeze gently.',
    'FRANCHOVY · My glass just sneezed.',
    'LGTM · What shall I call the bug?',
    'YOU · Saúde.',
  ],
  monday: [
    'BRAINORB · I gave the clanker the bakery’s payment code. Try it.',
    'LGTM · Sending one lime.',
    'LGTM · Delivery timed out. Retry?',
    'YOU · BrainOrb, is that a lime in your glass?',
    'BRAINORB · Yes. Last time I pressed retry we had to repaint.',
  ],
  tuesday: [
    'FRANCHOVY · I asked it to put a little twist on top.',
    'LGTM · Trying on the lime.',
    'YOU · Is the whisk wearing a hat?',
    'BRAINORB · It’s asked me to take a picture.',
    'LGTM · For my job application. The sardine tin needs a night shift.',
  ],
  wednesday: [
    'BRAINORB · Shadrach says we should try peer-to-peer. Your serve.',
    'LGTM · Looking for a peer.',
    'FRANCHOVY · Mine! … Oh.',
    'BRAINORB · Direct delivery. No server required.',
    'YOU · I just served. I’d quite like my lime back.',
  ],
  thursday: [
    'FRANCHOVY · I got the clanker a job at FIAT LUX.',
    'LGTM · Now serving ticket 9999.',
    'BRAINORB · Hey! That was my lime.',
    'LGTM · You accepted a variable rate.',
    'FRANCHOVY · It varies. Sometimes I get his chair.',
  ],
  friday: [
    'BRAINORB · Last patch. I taught it to clear the table.',
    'LGTM · Saving time.',
    'FRANCHOVY · There goes my lime.',
    'LGTM · I can save you ten minutes if you all go straight to bed.',
    'YOU · Give them back. We were using those.',
  ],
};

export const LINE_AT = [0, 2.15, 5.35, 8.8] as const;
