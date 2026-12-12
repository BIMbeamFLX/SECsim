import { describe, expect, it } from 'vitest';
import {
  AI,
  type AiProfile,
  createMatch,
  type MatchInput,
  RULES,
} from '../src/minigames/pingpong/logic';
import {
  COFFEE_AI,
  lobbyRule,
  parseWelcome,
  WELCOME,
  WELCOME_AI,
  welcomeNote,
  welcomePlan,
} from '../src/minigames/pingpong/welcome';
import { createRng } from '../src/util/random';

/** A human-like player: reacts late, misreads the ball, aims with jitter (keys or mouse). */
interface Human {
  reactionS: number;
  errorM: number;
  aimM: number;
  mouse: boolean;
}
const NOVICE_KEYS: Human = { reactionS: 0.35, errorM: 0.16, aimM: 0.12, mouse: false };
const AVERAGE_KEYS: Human = { reactionS: 0.27, errorM: 0.11, aimM: 0.1, mouse: false };
const AVERAGE_MOUSE: Human = { reactionS: 0.25, errorM: 0.09, aimM: 0.1, mouse: true };

/** Play one match; true if the human wins, with its length in seconds. */
function play(human: Human, profile: AiProfile, seed: number): { won: boolean; seconds: number } {
  const rng = createRng(`human:${seed}`);
  const match = createMatch({
    difficulty: 'chill',
    profile,
    tape: WELCOME.tape,
    pointsToWin: WELCOME.pointsToWin,
    seed: `welcome:${seed}`,
  });
  let lastVy = 0;
  let wait = 0;
  let guess = 0;
  let offset = 0;
  let t = 0;
  const dt = 1 / 120;
  while (match.state.phase !== 'over' && t < 600) {
    const s = match.state;
    const ball = s.ball;
    if (ball.vy < 0 && lastVy >= 0 && s.phase === 'rally') {
      wait = human.reactionS;
      guess = rng.gauss(0, human.errorM);
      offset = rng.gauss(0, human.aimM);
    }
    lastVy = ball.vy;
    let input: MatchInput = {
      move: 0,
      targetX: null,
      serve: s.phase === 'serve' && s.server === 'player' && s.phaseS > 0.6,
    };
    if (s.phase === 'rally' && ball.vy < 0) {
      wait -= dt;
      if (wait <= 0) {
        const arrive = (-RULES.paddleLineM - ball.y) / ball.vy;
        const target = ball.x + ball.vx * Math.max(arrive, 0) + guess + offset;
        if (human.mouse) input = { move: 0, targetX: target, serve: false };
        else {
          const d = target - s.player.x;
          input = { move: Math.abs(d) < 0.03 ? 0 : Math.sign(d), targetX: null, serve: false };
        }
      }
    }
    match.step(dt, input);
    t += dt;
  }
  return { won: match.state.winner === 'player', seconds: t };
}

function winRate(human: Human, profile: AiProfile, n = 160): { rate: number; minutes: number } {
  let wins = 0;
  let seconds = 0;
  for (let i = 0; i < n; i += 1) {
    const result = play(human, profile, i);
    if (result.won) wins += 1;
    seconds += result.seconds;
  }
  return { rate: wins / n, minutes: seconds / n / 60 };
}

describe('the welcome match against Pablo', () => {
  it('plays to 3 (Felix 2026-11-27), harder than Chill, easier than Cohort', () => {
    expect(WELCOME.pointsToWin).toBe(3);
    expect(RULES.winBy).toBe(2);
    expect(welcomePlan(0).intro[0].text).toMatch(/First to 3, win by 2/);
    expect(WELCOME_AI.maxSpeedMps).toBeGreaterThan(AI.chill.maxSpeedMps);
    expect(WELCOME_AI.maxSpeedMps).toBeLessThan(AI.cohort.maxSpeedMps);
    expect(WELCOME_AI.reactionS).toBeLessThan(AI.chill.reactionS);
    expect(WELCOME_AI.reactionS).toBeGreaterThan(AI.cohort.reactionS);
    expect(COFFEE_AI).toEqual(AI.chill);
  });

  it('is fair but not trivial: a novice can win, a good average player usually does', () => {
    const novice = winRate(NOVICE_KEYS, WELCOME_AI);
    const average = winRate(AVERAGE_KEYS, WELCOME_AI);
    const mouse = winRate(AVERAGE_MOUSE, WELCOME_AI);
    // Felix 2026-11-26: "beating Pablo once is enough, but it must not be totally easy".
    // Target per match: a novice 30 to 50 %, an average player 60 to 80 %.
    expect(novice.rate).toBeGreaterThan(0.3);
    expect(novice.rate).toBeLessThan(0.5);
    expect(average.rate).toBeGreaterThan(0.6);
    expect(average.rate).toBeLessThan(0.8);
    expect(mouse.rate).toBeLessThan(0.9);
    // Short: under a minute per match.
    expect(average.minutes).toBeLessThan(1);
  });

  it('gets easier after two losses, so a novice is not stuck', () => {
    const plain = winRate(NOVICE_KEYS, WELCOME_AI);
    const coffee = winRate(NOVICE_KEYS, COFFEE_AI);
    expect(coffee.rate).toBeGreaterThan(plain.rate + 0.08);
  });

  it('plans Pablo, then the coffee hand after two losses, then LGTM after three', () => {
    expect(welcomePlan(0)).toMatchObject({ coffee: false, lgtm: false, profile: WELCOME_AI });
    expect(welcomePlan(1)).toMatchObject({ coffee: false, lgtm: false });
    expect(welcomePlan(2)).toMatchObject({ coffee: true, lgtm: false, profile: COFFEE_AI });
    expect(welcomePlan(3)).toMatchObject({ coffee: false, lgtm: true });
    expect(welcomePlan(9).lgtm).toBe(true);
    expect(welcomePlan(Number.NaN)).toMatchObject({ coffee: false, lgtm: false });
    for (const n of [0, 1, 2, 3]) expect(welcomePlan(n).intro.length).toBeGreaterThan(0);
    expect(welcomePlan(3).intro.some((line) => line.speaker === 'LGTM')).toBe(true);
  });

  it('says what comes next on the result card', () => {
    const won = welcomeNote(true, welcomePlan(0), 0);
    expect(won).toMatch(/Demo Day/);
    expect(won).toMatch(/annex/);
    expect(won).toMatch(/14:00/);
    expect(won).not.toMatch(/Walk|Lido|Mapsky|pitch|grill|taxi|\beat\b/i);
    expect(welcomeNote(true, welcomePlan(3), 3)).toMatch(/LGTM/);
    expect(welcomeNote(false, welcomePlan(0), 1)).toMatch(/rematch/i);
    expect(welcomeNote(false, welcomePlan(1), 2)).toMatch(/coffee/i);
    expect(welcomeNote(false, welcomePlan(2), 3)).toMatch(/LGTM/);
  });

  it('states its own rule in the lobby while it is pending, the rematch rule after', () => {
    expect(lobbyRule(true)).toMatch(/first to 3, win by 2/);
    expect(lobbyRule(true)).not.toMatch(/7/);
    expect(lobbyRule(false)).toMatch(new RegExp(`^First to ${RULES.pointsToWin}, win by 2`));
  });

  it('promises the tech stack reward in the welcome match only', () => {
    expect(lobbyRule(true)).toContain('Win it and Pablo hands over something for your tech stack.');
    expect(lobbyRule(false)).toBe(`First to ${RULES.pointsToWin}, win by ${RULES.winBy}.`);
    expect(lobbyRule(false)).not.toMatch(/tech stack|hands over|reward|radio|win it/i);
  });

  it('does not serve at a player who is still reading', () => {
    const match = createMatch({
      difficulty: 'chill',
      profile: WELCOME_AI,
      tape: WELCOME.tape,
      pointsToWin: WELCOME.pointsToWin,
      firstServer: 'player',
    });
    const idle: MatchInput = { move: 0, targetX: null, serve: false };
    for (let t = 0; t < 120; t += 1 / 60) expect(match.step(1 / 60, idle)).toEqual([]);
    expect(match.state.phase).toBe('serve');
    expect(match.state.score).toEqual({ player: 0, pablo: 0 });
  });

  it('reads stored losses defensively', () => {
    expect(parseWelcome(null)).toBe(0);
    expect(parseWelcome('2')).toBe(2);
    expect(parseWelcome('-1')).toBe(0);
    expect(parseWelcome('x')).toBe(0);
  });
});
