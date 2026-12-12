import { canWalkHome } from './house';

interface Point { x: number; z: number }

const STEP = 0.16;
// Centre the search on the player's exact position, allowing a full house width either way.
const WIDTH = 2 * Math.ceil(12 / STEP) + 1;
const HEIGHT = 2 * Math.ceil(8 / STEP) + 1;
const COUNT = WIDTH * HEIGHT;
const START = Math.floor(COUNT / 2);

/** Every obstacle is axis-aligned and wider than STEP. Check all four corners of
 * each small swept box, so a diagonal cannot shave the corner of a bed or jamb. */
function clear(a: Point, b: Point): boolean {
  const dx = b.x - a.x, dz = b.z - a.z;
  const count = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / STEP);
  let x = a.x, z = a.z;
  for (let i = 1; i <= count; i++) {
    const nx = i === count ? b.x : a.x + dx * i / count;
    const nz = i === count ? b.z : a.z + dz * i / count;
    if (!canWalkHome(nx, nz) || !canWalkHome(nx, z) || !canWalkHome(x, nz)) return false;
    x = nx;
    z = nz;
  }
  return true;
}

/** Future waypoints, excluding the start. A furniture click lands on nearby reachable floor. */
export function homePath(x: number, z: number, toX: number, toZ: number): Point[] {
  if (!canWalkHome(x, z) || !Number.isFinite(toX) || !Number.isFinite(toZ)) return [];
  if (x === toX && z === toZ) return [];
  const start = { x, z }, goal = { x: toX, z: toZ };
  if (clear(start, goal)) return [goal];

  const point = (id: number) => ({
    x: x + ((id % WIDTH) - (START % WIDTH)) * STEP,
    z: z + (Math.floor(id / WIDTH) - Math.floor(START / WIDTH)) * STEP,
  });
  const parent = new Int16Array(COUNT).fill(-1);
  const queue = [START];
  parent[START] = START;
  let best = START, distance = Infinity;
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head], p = point(id);
    const d = Math.hypot(toX - p.x, toZ - p.z);
    // For a click centred on a table, prefer its near side over a marginally closer
    // tile across it. BFS reaches the shorter walk first.
    const exact = d <= STEP && clear(p, goal);
    if (exact || d + STEP / 2 < distance) {
      best = id;
      distance = d;
      if (exact) break;
    }
    // Walk only cardinal edges. The solid exterior stops expansion before the grid boundary.
    for (const next of [id + 1, id - 1, id + WIDTH, id - WIDTH]) {
      if (parent[next] !== -1) continue;
      const q = point(next);
      if (canWalkHome(q.x, q.z)) {
        parent[next] = id;
        queue.push(next);
      } else parent[next] = -2;
    }
  }

  // Skip redundant grid turns wherever a straight walk is safe.
  const path: Point[] = [];
  if (distance > 0 && clear(point(best), goal)) path.push(goal);
  for (let id = best; id !== START; id = parent[id]) {
    if (!path.length || !clear(point(parent[id]), path[path.length - 1])) path.push(point(id));
  }
  return path.reverse();
}
