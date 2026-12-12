/** Optional spring ramp beside the Beco da Levada. West is -x, across the tiled house. */
import { SCOOTER } from './config';
import type { ScooterInput, ScooterState } from './dynamics';

export const HOP = {
  house: 'w1034547110',
  entryX: 143,
  lipX: 134,
  landX: 92,
  z: 765.5,
  halfWidthM: 2.25,
  heading: -Math.PI / 2,
  airS: 3.2,
} as const;

type Height = (x: number, z: number) => number;
const travelM = HOP.lipX - HOP.landX;
const speed = travelM / HOP.airS;
const halfWheel = SCOOTER.wheelbaseM / 2;

function ease(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

/** The same banking and spring lip for the wheels and the visible steel deck. */
export function deckY(ground: Height, x: number, z: number): number {
  const u = Math.min(1, Math.max(0, (HOP.entryX - x) / (HOP.entryX - HOP.lipX)));
  const floor = ground(x, z);
  return floor + 0.06 + (ground(x, HOP.z) - floor + 2.6) * u * u;
}

/** Only take over on a deliberate boosted approach. Ordinary travel stays with Rapier. */
export function createRoofHop(ground: Height, landingClear: () => boolean) {
  const lip = deckY(ground, HOP.lipX, HOP.z);
  const front = ground(HOP.landX - halfWheel, HOP.z);
  const back = ground(HOP.landX + halfWheel, HOP.z);
  const touchdown = (front + back) / 2;
  const slope = Math.atan((front - back) / SCOOTER.wheelbaseM);
  let run: { start: ScooterState; rampS: number; elapsed: number } | null = null;
  let progress = 0;
  let spinAt = 0;
  let spin = 0;
  let receiptS = 0;
  let blocked = false;

  return {
    get active() { return run !== null; },
    get cameraLift() { return Math.sin(Math.PI * progress) ** 2; },
    // Turn the model only. The camera and navigation keep the actual direction of travel.
    get twist() { return -spin * 2 * Math.PI * ease((progress - spinAt) / 0.4); },
    reset() {
      run = null;
      progress = spin = receiptS = 0;
      blocked = false;
    },
    prompt(state: ScooterState, towing: boolean): string | null {
      if (run) {
        if (spin) return 'Roof hop · 360°';
        if (progress < 0.5) return 'Roof hop · Tap A or D in the air for a 360°';
        return 'Roof hop · Stick the landing';
      }
      if (receiptS > 0) return spin
        ? '360° landed · ' + travelM + ' m · Clanker still calculating the route.'
        : 'Roof cleared · ' + travelM + ' m · ' + HOP.airS + ' s airborne';
      if (state.x < HOP.lipX || state.x > 161 || Math.abs(state.z - HOP.z) > 8 ||
          Math.sin(state.heading) > -0.3) return null;
      if (towing) return 'Roof hop · Stop and press G to unhitch first';
      if (blocked) return 'Roof hop · Clear the landing first';
      return 'Roof hop · Hold W + Shift up the striped ramp';
    },
    step(before: ScooterState, input: ScooterInput, dt: number, towing: boolean): ScooterState | null {
      if (!(dt > 0)) return null;
      const h = Math.min(dt, SCOOTER.drive.maxDtS);
      receiptS = Math.max(0, receiptS - h);
      if (!run) {
        blocked = false;
        if (towing || !input.boost || input.throttle <= 0 || before.speed < 0 ||
            before.x > HOP.entryX || before.x < HOP.lipX ||
            Math.abs(before.z - HOP.z) > HOP.halfWidthM - 0.25 ||
            Math.sin(before.heading) > -0.8 ||
            Math.abs(before.y - deckY(ground, before.x, before.z)) > 0.4) return null;
        if (!landingClear()) {
          blocked = true;
          return null;
        }
        run = { start: before, rampS: (before.x - HOP.lipX) / speed, elapsed: 0 };
        progress = spin = receiptS = 0;
      }
      run.elapsed += h;
      const { elapsed, rampS, start } = run;
      const state = { ...before, heading: HOP.heading, steer: 0, lean: 0, speed };
      if (elapsed < rampS) {
        // Straighten on the deck, without snapping sideways when entering off-centre.
        const mix = ease(elapsed / rampS);
        state.x = start.x - elapsed * speed;
        state.z = start.z + (HOP.z - start.z) * mix;
        state.y = deckY(ground, state.x, state.z);
        const rise = deckY(ground, state.x - halfWheel, state.z) -
          deckY(ground, state.x + halfWheel, state.z);
        state.pitch = Math.atan(rise / SCOOTER.wheelbaseM);
        return state;
      }

      progress = Math.min(1, (elapsed - rampS) / HOP.airS);
      if (!spin && progress > 0.04 && progress < 0.5 && Math.abs(input.steer) > 0.4) {
        spin = Math.sign(input.steer);
        spinAt = progress;
      }
      // Solve the ballistic arc for the two actual ground heights and level the wheels on landing.
      const t = progress;
      const g = SCOOTER.drive.gravityMps2;
      state.x = HOP.lipX - travelM * t;
      state.z = HOP.z;
      state.y = lip + (touchdown - lip) * t + g * HOP.airS ** 2 * t * (1 - t) / 2;
      const vertical = (touchdown - lip) / HOP.airS + g * HOP.airS * (0.5 - t);
      const pitch = 0.56 * Math.atan2(vertical, speed);
      state.pitch = pitch + (slope - pitch) * ease((t - 0.73) / 0.27);
      if (t === 1) {
        run = null;
        progress = 0;
        receiptS = 3;
      }
      return state;
    },
  };
}
