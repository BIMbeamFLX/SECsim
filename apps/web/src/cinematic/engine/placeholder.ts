/**
 * Stand-in sets for scenes nobody has registered yet, so the whole intro plays end to end:
 * a grey box room on the studio stage, nothing extra on the world stage (the real world is
 * filmed along the shot's track).
 */
import {
  BoxGeometry,
  Color,
  DirectionalLight,
  GridHelper,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';
import type { CinematicContext, CinematicScene, Stage } from './types';

/** Number of stand-in desks. */
const DESKS = 12;

/** A placeholder set for a scene id. */
export function createPlaceholderScene(id: string, stage: Stage): CinematicScene {
  const disposables: { dispose(): void }[] = [];
  return {
    id,
    camera: null,
    async init(ctx: CinematicContext): Promise<void> {
      if (stage === 'world') return;
      ctx.stageScene.background = new Color(0x1b1f26);
      const floor = new PlaneGeometry(20, 12);
      const floorMaterial = new MeshStandardMaterial({ color: 0x5b6068, roughness: 0.95 });
      const ground = new Mesh(floor, floorMaterial);
      ground.rotation.x = -Math.PI / 2;
      const grid = new GridHelper(20, 20, 0x8a9099, 0x3a3f47);
      grid.position.y = 0.002;
      const box = new BoxGeometry(1.6, 0.75, 0.8);
      const deskMaterial = new MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.7 });
      const accent = new MeshStandardMaterial({
        color: 0xf7931a,
        emissive: 0xf7931a,
        emissiveIntensity: 0.6,
      });
      const rng = ctx.rng(`placeholder:${id}`);
      for (let i = 0; i < DESKS; i += 1) {
        const desk = new Mesh(box, i === 7 ? accent : deskMaterial);
        const row = i % 2 === 0 ? -1.6 : 1.6;
        desk.position.set(-7.5 + Math.floor(i / 2) * 2.8, 0.375, row + rng.range(-0.1, 0.1));
        ctx.root.add(desk);
      }
      const sky = new HemisphereLight(0xdfe6ef, 0x30343a, 1.4);
      const key = new DirectionalLight(0xffffff, 1.6);
      key.position.set(4, 8, 5);
      ctx.root.add(ground, grid, sky, key);
      disposables.push(floor, floorMaterial, box, deskMaterial, accent, grid);
    },
    update(): void {},
    dispose(): void {
      for (const item of disposables) item.dispose();
      disposables.length = 0;
    },
  };
}
