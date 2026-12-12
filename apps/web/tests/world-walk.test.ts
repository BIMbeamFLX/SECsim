import type { InstancedMesh, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { ART2D } from '../src/art2d';
import { KICK_COLORS } from '../src/vehicles/kick';
import { createRabbit, rabbitPose } from '../src/walk/rabbit';
import { rentalSpots } from '../src/walk/rental';
import { RENTAL_ROW } from '../src/walk/walk.data';
import {
  createWorldRabbit,
  RABBIT_ART,
  RABBIT_SPRITE_M,
  rabbitArtFor,
  spriteFacing,
} from '../src/world/walk/rabbit';
import {
  createRentalRow,
  paintRentalSign,
  RENTAL_ART,
  RENTAL_CANVAS,
  RENTAL_SIGN,
} from '../src/world/walk/rental';

/** A 2D context that records the words it writes. */
function recorder() {
  const words: string[] = [];
  const g = {
    fillStyle: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    fillRect: () => {},
    drawImage: () => {},
    fillText: (text: string) => words.push(text),
  };
  return { g: g as unknown as CanvasRenderingContext2D, words };
}

describe('the kick rental at the Lido gate', () => {
  it('parks the row as one instanced draw, takes the nearest kick and puts it back', () => {
    const row = createRentalRow(() => 14);
    const kicks = row.object.getObjectByName('walk:rental-kicks') as InstancedMesh;
    expect(kicks.count).toBe(RENTAL_ROW.count);
    const spots = rentalSpots();
    expect(row.nearestM(spots[2].x, spots[2].z)).toBeCloseTo(0, 9);
    expect(row.take(spots[2].x + 0.1, spots[2].z)).toBe(true);
    expect(row.parked()).toBe(RENTAL_ROW.count - 1);
    expect(kicks.count).toBe(RENTAL_ROW.count - 1);
    expect(row.nearestM(spots[2].x, spots[2].z)).toBeCloseTo(RENTAL_ROW.spacingM, 9);
    row.reset();
    expect(row.parked()).toBe(RENTAL_ROW.count);
    for (let i = 0; i < RENTAL_ROW.count; i += 1) row.take(0, 0);
    expect(row.take(0, 0)).toBe(false);
    expect(row.nearestM(0, 0)).toBe(Infinity);
    row.dispose();
  });

  it('writes the price and the joke on the enamel plate, white until the picture loads', () => {
    const { g, words } = recorder();
    paintRentalSign(g, null);
    expect(words).toEqual([RENTAL_SIGN.price, RENTAL_SIGN.note]);
    expect(RENTAL_SIGN.price).toBe('500 sats');
    expect(ART2D[RENTAL_ART]).toEqual({
      path: 'art2d/world/kick-rental.webp',
      width: 512,
      height: 256,
      alpha: false,
    });
    expect(RENTAL_CANVAS.width / RENTAL_CANVAS.height).toBe(2);
    // No canvas in node: the board keeps the plain enamel colour.
    const row = createRentalRow(() => 0);
    const plates: Mesh[] = [];
    row.object.traverse((child) => {
      if (child.name === 'walk:rental-plate') plates.push(child as Mesh);
    });
    // Two faces back to back in one mesh, upright on the stand's canopy.
    expect(plates).toHaveLength(1);
    const plate = plates[0];
    const material = plate.material as MeshStandardMaterial;
    expect(material.map).toBeNull();
    expect(material.color.getHex()).toBe(KICK_COLORS.white);
    expect(plate.parent?.name).toBe('walk:rental-stand');
    expect(plate.position.y).toBeCloseTo(2.6, 9);
    expect(row.object.getObjectByName('walk:rental-pole')).toBeUndefined();
    const position = plate.geometry.getAttribute('position');
    const normal = plate.geometry.getAttribute('normal');
    expect(position.count).toBe(8);
    const facings: number[] = [];
    for (let face = 0; face < 2; face += 1) {
      // Each face stands off the middle on the side it faces: the two never fight.
      let x = 0;
      let z = 0;
      for (let i = face * 4; i < face * 4 + 4; i += 1) {
        x += position.getX(i) / 4;
        z += position.getZ(i) / 4;
      }
      expect(Math.hypot(x, z)).toBeGreaterThan(0);
      expect(x * normal.getX(face * 4) + z * normal.getZ(face * 4)).toBeGreaterThan(0);
      facings.push(Math.atan2(normal.getX(face * 4), normal.getZ(face * 4)));
    }
    expect(Math.abs(Math.cos(facings[0] - facings[1]) + 1)).toBeLessThan(1e-9);
    row.dispose();
  });
});

describe('the white rabbit in the world', () => {
  it('shows the running picture while it leads and the sitting one while it waits', () => {
    const rabbit = createRabbit();
    const waiting = rabbitPose(rabbit);
    expect(rabbitArtFor(waiting)).toBe('sit');
    expect(rabbitArtFor({ ...waiting, ears: 0.6 })).toBe('run');
    expect(ART2D[RABBIT_ART.run].alpha).toBe(true);
    expect(ART2D[RABBIT_ART.sit].alpha).toBe(true);
    // Its running body is the 0.6 m of the code-built rabbit.
    expect(RABBIT_SPRITE_M * (470 / 512)).toBeCloseTo(0.6, 1);
  });

  it('faces the way it looks on screen, and looks back at a camera inwards', () => {
    // A camera at the origin looking north (-z): its right is east (+x).
    const view = { x: 0, z: 0, rightX: 2, rightZ: 0 };
    const at = { x: 0, z: -10 };
    expect(spriteFacing({ ...at, yaw: Math.PI / 2 }, view, -1)).toBe(1);
    expect(spriteFacing({ ...at, yaw: -Math.PI / 2 }, view, 1)).toBe(-1);
    // Running away from the camera it shows its back: the last side stays.
    expect(spriteFacing({ ...at, yaw: Math.PI }, view, -1)).toBe(-1);
    expect(spriteFacing({ ...at, yaw: Math.PI }, view, 1)).toBe(1);
    // Looking at the camera from the right of the picture, it turns left, and the other way.
    expect(spriteFacing({ x: 3, z: -10, yaw: 0 }, view, 1)).toBe(-1);
    expect(spriteFacing({ x: -3, z: -10, yaw: 0.1 }, view, -1)).toBe(1);
    // Right in the middle it keeps its side.
    expect(spriteFacing({ x: 0.2, z: -10, yaw: 0 }, view, 1)).toBe(1);
    // Looking south while the camera looks south: east is on the left of the screen.
    const south = { x: 0, z: 0, rightX: -1, rightZ: 0 };
    expect(spriteFacing({ x: 0, z: 10, yaw: Math.PI / 2 }, south, 1)).toBe(-1);
  });

  it('is the code-built rabbit where no picture loads, posed on the ground and hidden', () => {
    const view = createWorldRabbit();
    expect(view.skin).toBe('model');
    const pose = { ...rabbitPose(createRabbit()), x: 3, z: 4, lift: 0.2 };
    view.show(pose, 10);
    const model = view.object.getObjectByName('white-rabbit');
    expect(model?.visible).toBe(true);
    expect(model?.position.toArray()).toEqual([3, 10.2, 4]);
    view.hide();
    expect(model?.visible).toBe(false);
    view.dispose();
    view.dispose();
  });
});
