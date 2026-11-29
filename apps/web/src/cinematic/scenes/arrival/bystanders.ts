/**
 * People at the airport of the arrival (round 20): travellers waiting at the belt (s20) and
 * locals at the doors and the kerb (s21 to s23), so the player does not land on an empty
 * island. MakeHuman cast figures (CC0) in their lighter builds (`cast/face/far/`, about 1.7k to
 * 2k triangles, faces on the same 1024 px atlas; none comes closer than a few metres) playing
 * their idle clip. They stand clear of the walk of the player, Gigi, the scooter and the
 * trailer (MARK in arrival.ts); a missing file only leaves its spot empty. None of them speaks,
 * so all are grey extras (cinematic/extras.ts).
 */
import { type Group } from 'three';
import { CAST, type CastId, castLod2File } from '../../../npc/cast';
import { dressExtra } from '../../extras';
import { type Figure, loadFigure } from '../office/figure';

/** One person: figure, spot in the forecourt frame (x, z) and facing yaw. */
export interface Bystander {
  id: CastId;
  x: number;
  z: number;
  yaw: number;
}

/**
 * Spots in the forecourt frame (facade at z = -6, kerb at z = 1.5, belt loop around
 * x 7, z -15). The player walks along x of about 0 and the scooter waits at x -2.6.
 */
export const BYSTANDERS: readonly Bystander[] = [
  // Baggage hall, beyond the belt, facing it (s20).
  { id: 'pax_dad', x: 12.8, z: -14.0, yaw: -2.4 },
  { id: 'elder_black', x: 10.7, z: -17.9, yaw: -0.4 },
  { id: 'pax_student', x: 9.2, z: -12.7, yaw: Math.PI - 0.3 },
  // Forecourt: by the doors and at the kerb (s21, s22, s23).
  { id: 'fisherman', x: 5.6, z: -3.6, yaw: -1.9 },
  { id: 'tourist', x: 3.6, z: 0.6, yaw: -2.7 },
  { id: 'market_woman', x: -6.4, z: -4.3, yaw: 0.9 },
  { id: 'waiter', x: -5.6, z: 0.9, yaw: 0.4 },
];

/** The loaded bystanders; call update every frame. */
export interface Bystanders {
  update(dt: number): void;
  dispose(): void;
}

/** Load the bystanders and add them to `parent` (the forecourt anchor). */
export async function loadBystanders(baseUrl: string, parent: Group): Promise<Bystanders> {
  const loaded = await Promise.allSettled(
    BYSTANDERS.map((b, i) =>
      loadFigure(baseUrl, castLod2File(b.id), CAST[b.id].heightM, 'stand', undefined, i * 0.9),
    ),
  );
  const figures: Figure[] = [];
  loaded.forEach((result, i) => {
    if (result.status !== 'fulfilled') return;
    const figure = result.value;
    const spot = BYSTANDERS[i];
    figure.object.position.set(spot.x, 0, spot.z);
    figure.object.rotation.y = spot.yaw;
    figure.object.name = `arrival-bystander-${spot.id}`;
    dressExtra(figure.object, spot.id, 'arrival', `bystander:${i}`);
    parent.add(figure.object);
    figures.push(figure);
  });
  return {
    update(dt: number): void {
      for (const figure of figures) figure.update(dt);
    },
    dispose(): void {
      for (const figure of figures) {
        figure.object.removeFromParent();
        figure.dispose();
      }
      figures.length = 0;
    },
  };
}
