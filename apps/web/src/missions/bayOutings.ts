import { readStored, writeStored } from '../collectibles/store';
import type { GroundPoint } from '../npc/logic';
import type { NpcSystem } from '../npc/system';
import { CITY_APPROACHES } from '../world/layers/props/cityStory';

export type BayOuting = 'workshop' | 'walk' | 'photo';
export const OUTING_START = {
  photo: CITY_APPROACHES.bankAlley,
  workshop: { x: 156.1, z: 736.5 },
  // On the 36 m pedestrian segment of Promenade do Funchal west of the fort.
  walk: { x: 1397.5, z: 1131.73 },
} as const;
const CHAIRS = [
  // needs Pablo's release
  { id: 'pablo', x: 155.1, z: 739.9, text: 'Join Pablo at the hand press' },
  { id: 'jin', x: 157.8, z: 737.25, text: 'File the café copy with Jin' },
] as const;
/**
 * The cohort at the workshop tables: id, x, z. Gigi's kick-off stages the same cast at its own
 * places (kickoff/stage.ts): Gigi at KICKOFF_STAGE, the others seated on KICKOFF_SEATS, none at
 * the workshop spots here.
 */
export const COHORT: readonly [string, number, number][] = [
  ['gigi', 152.1, 736.5],
  ['brainorb', 153.5, 732.8],
  ['bitblitboi', 154, 740.1],
  ['shadrach', 159.3, 736.9],
  ['franchovy', 153.3, 736.4],
  ['secrab', 156.7, 741],
  ['mapsky', 162, 737.5],
  ['flx600', 159, 732.9],
];
const KEY = 'secsim.w1.workshop-partner';
export function workshopPartner(): 'jin' | 'pablo' | null {
  const saved = readStored(KEY);
  return saved === 'jin' || saved === 'pablo' ? saved : null;
}

/** The two outings use the island's actual NPCs, terrain and movement controls. */
export function createBayOutings(
  npcs: NpcSystem,
  photoFramed: () => boolean,
  hasReplacement: () => boolean,
  mountCohort?: () => () => void,
) {
  let releaseCohort: (() => void) | undefined;
  let photoTaken = false;
  let active: BayOuting | null = null;
  let last: GroundPoint | null = null;
  let distance = 0;
  const trail: GroundPoint[] = [];
  let action: (() => void) | null = null;
  let prompt = '';
  const moved = new Map<string, GroundPoint & { visible: boolean; facing?: number }>();
  function finish() {
    for (const [id, point] of moved) {
      npcs.moveTo(id, point.x, point.z, point.facing);
      npcs.setHidden(id, !point.visible);
    }
    releaseCohort?.();
    releaseCohort = undefined;
    moved.clear();
    active = null;
    action = null;
    last = null;
    trail.length = 0;
    prompt = '';
  }
  function start(kind: BayOuting) {
    finish();
    active = kind;
    distance = 0;
    photoTaken = false;
    if (kind === 'photo') return;
    const present = npcs.list();
    function place(id: string, x: number, z: number, yaw: number) {
      const who = present.find((p) => p.id === id);
      if (who && npcs.moveTo(id, x, z, yaw)) {
        moved.set(id, who);
        npcs.setHidden(id, false);
      }
    }
    if (kind === 'workshop') {
      releaseCohort = mountCohort?.();
      for (const c of CHAIRS) place(c.id, c.x, c.z, Math.PI);
      for (const [id, x, z] of COHORT) place(id, x, z, Math.atan2(156 - x, 736.5 - z));
    } else {
      const p = OUTING_START.walk;
      place('gigi', p.x + 2, p.z + 0.17, -Math.PI / 2);
      place('pablo', p.x + 3.5, p.z + 0.3, -Math.PI / 2);
      place('jin', p.x + 5, p.z + 0.43, -Math.PI / 2);
    }
  }
  function update(at: GroundPoint) {
    action = null;
    if (!active) return;
    if (active === 'photo') {
      const p = OUTING_START.photo;
      const range = Math.hypot(at.x - p.x, at.z - p.z);
      if (range > 12) {
        finish();
        return;
      }
      if (photoTaken) {
        action = finish;
        return;
      }
      prompt = 'Frame the white parcel and the cash under the lamp';
      if (range < 5 && photoFramed()) {
        prompt = 'E · Photograph the parcel and cash';
        action = () => {
          photoTaken = true;
          if (hasReplacement()) {
            writeStored('secsim.bank-photo.relay', 'retained');
            prompt =
              'Simulated signature and timestamp · SicherNet removed · 1 relay rejected · 3 retained · E to close';
          } else prompt = 'Content removed. Reason: ✨ · E to close';
        };
      }
      return;
    }
    if (active === 'workshop') {
      if (Math.hypot(at.x - 156, at.z - 736) > 32) {
        finish();
        return;
      }
      const nearest = CHAIRS.map((c) => ({ c, d: Math.hypot(c.x - at.x, c.z - at.z) })).sort(
        (a, b) => a.d - b.d,
      )[0];
      // The prompt speaks as him.
      // needs Gigi's release
      prompt = 'Captain Gigi · Choose a workshop table';
      if (nearest.d <= 2.6) {
        prompt = 'E · ' + nearest.c.text;
        action = () => {
          writeStored(KEY, nearest.c.id);
          finish();
        };
      }
      return;
    }
    const step = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
    if (step > 15) {
      finish();
      return;
    }
    if (!last || step >= 0.45) {
      distance += step;
      last = { x: at.x, z: at.z };
      trail.unshift(last);
      if (trail.length > 17) trail.pop();
      for (const [i, id] of ['gigi', 'pablo', 'jin'].entries()) {
        const index = 4 + i * 4;
        const point = trail[index],
          ahead = trail[index - 1];
        if (point && ahead && moved.has(id))
          npcs.moveTo(id, point.x, point.z, Math.atan2(ahead.x - point.x, ahead.z - point.z));
      }
    }
    prompt = distance < 12 ? 'Lead the crew along the waterfront' : 'E · Finish your walk here';
    if (distance >= 12) action = finish;
  }
  return {
    start,
    update,
    finish,
    get prompt() {
      return active ? prompt : null;
    },
    get active() {
      return active;
    },
    use() {
      if (!action) return false;
      action();
      return true;
    },
  };
}
