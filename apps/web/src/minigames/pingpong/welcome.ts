/**
 * The story's welcome match against Pablo (docs/FIRST-HOUR.md 4.3, Felix 2026-11-26: "beating
 * Pablo once is enough, but it must not be too easy"). One match to 3 (Felix 2026-11-27), win
 * by 2, that must be won. After two losses Pablo plays with his coffee hand; after three, BrainOrb's agent LGTM
 * takes the paddle and wins it for you. Pure, no DOM.
 */
import type { Line } from './commentary';
import { type AiProfile, RULES } from './logic';

/**
 * Pablo in the welcome match: between Chill and Cohort. Simulated to 3, win by 2 (400 matches
 * each): a novice on keys wins about 38 %, an average player on keys 67 %, on the mouse 82 %.
 */
export const WELCOME_AI: AiProfile = {
  maxSpeedMps: 2.0,
  reactionS: 0.25,
  errorM: 0.17,
  aimSpread: 0.45,
  outChance: 0.11,
};

/** Pablo with the coffee hand: the Chill numbers. */
export const COFFEE_AI: AiProfile = {
  maxSpeedMps: 1.7,
  reactionS: 0.3,
  errorM: 0.18,
  aimSpread: 0.35,
  outChance: 0.12,
};

/** Tunables of the welcome match. */
export const WELCOME = {
  pointsToWin: 3,
  /** Losses after which Pablo plays the coffee hand. */
  coffeeAfter: 2,
  /** Losses after which LGTM takes over. */
  lgtmAfter: 3,
  /** localStorage key of the welcome losses. */
  storageKey: 'secsim.pingpong.welcome.v1',
} as const;

/** How the next welcome match is played. */
export interface WelcomePlan {
  profile: AiProfile;
  pointsToWin: number;
  /** Pablo's coffee hand: the easier rematch after two losses. */
  coffee: boolean;
  /** LGTM plays the player's side and wins it. */
  lgtm: boolean;
  /** Lines before the first serve. */
  intro: readonly Line[];
}

const P = 'Pablo';

/** Plan of the next welcome match after this many losses. */
export function welcomePlan(losses: number): WelcomePlan {
  const lost = Math.max(0, Math.floor(Number.isFinite(losses) ? losses : 0));
  const lgtm = lost >= WELCOME.lgtmAfter;
  const coffee = !lgtm && lost >= WELCOME.coffeeAfter;
  let intro: readonly Line[];
  if (lgtm) {
    intro = [
      { speaker: 'BrainOrb', text: 'My agent LGTM wants a go. LGTM, take the paddle.' },
      { speaker: 'LGTM', text: 'Looks good to me. Merging into the rally.' },
    ];
  } else if (coffee) {
    intro = [{ speaker: P, text: 'Coffee hand. Fair is fair. Still first to 3.' }];
  } else if (lost > 0) {
    intro = [{ speaker: P, text: 'Again. First to 3. I go easy on nobody. Mostly.' }];
  } else {
    intro = [{ speaker: P, text: 'Welcome match. First to 3, win by 2. Beat me once.' }];
  }
  return {
    profile: coffee ? COFFEE_AI : WELCOME_AI,
    pointsToWin: WELCOME.pointsToWin,
    coffee,
    lgtm,
    intro,
  };
}

/** Rule line of the lobby card: the welcome rule while that match is pending. */
export function lobbyRule(welcomePending: boolean): string {
  return welcomePending
    ? `Welcome match: first to ${WELCOME.pointsToWin}, win by ${RULES.winBy}. Win it and Pablo ` +
        'hands over something for your tech stack.'
    : `First to ${RULES.pointsToWin}, win by ${RULES.winBy}. Win once and Pablo hands over ` +
        'something for your tech stack.';
}

/** Note on the result card of a welcome match. */
export function welcomeNote(won: boolean, plan: WelcomePlan, lossesAfter: number): string {
  if (won && plan.lgtm) return 'LGTM won it. LGTM says it is yours. LGTM is often wrong.';
  if (won) return `Pablo: "You are in. Mapsky has a pitch. Follow the arrow, E at Mapsky."`;
  if (lossesAfter >= WELCOME.lgtmAfter) return 'BrainOrb: "LGTM can do this." Space lets it try.';
  if (lossesAfter >= WELCOME.coffeeAfter) return 'Pablo switches to his coffee hand. Space.';
  return 'Space for the rematch. Pablo is already serving.';
}

/** Parse the stored welcome losses; 0 for anything unreadable. */
export function parseWelcome(text: string | null): number {
  if (!text) return 0;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}
