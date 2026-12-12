/** One draw call for the spring ramp, its chevrons and the landing checks. */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh,
  MeshStandardMaterial, type Scene } from 'three';
import type { PhysicsWorld } from '../physics/world';
import { extendMaterial, insertAfter } from '../render/shader';
import { deckY, HOP } from './roofHop';

type Point = [number, number, number];
type Height = (x: number, z: number) => number;

export function installRoofRamp(scene: Scene, physics: PhysicsWorld, ground: Height): () => void {
  const { entryX, lipX, landX, z, halfWidthM: half } = HOP;
  const vertices: number[] = [];
  const colours: number[] = [];
  const navy = 0x172b35, steel = 0x335160, cream = 0xfff3ce, amber = 0xffa123;
  const colour = new Color();
  function quad(tint: number, a: Point, b: Point, c: Point, d: Point): void {
    vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
    colour.setHex(tint);
    for (let i = 0; i < 6; i++) colours.push(colour.r, colour.g, colour.b);
  }
  function deck(x: number, side: number, paint = 0): Point {
    return [x, deckY(ground, x, z + side) + paint, z + side];
  }
  function base(x: number, side: number): Point {
    return [x, ground(x, z + side) - 0.3, z + side];
  }
  for (let x = entryX; x > lipX; x -= 0.5) {
    const next = x - 0.5;
    for (let s = -half; s < half; s += 0.75) {
      quad(navy, deck(x, s), deck(next, s), deck(next, s + 0.75), deck(x, s + 0.75));
    }
    for (const s of [-half, half]) {
      quad(Math.floor(x) % 2 ? steel : navy,
        deck(x, s), deck(next, s), base(next, s), base(x, s));
    }
  }
  quad(steel, deck(lipX, -half), deck(lipX, half), base(lipX, half), base(lipX, -half));
  const points = new Float32Array(vertices);
  const indices = Uint32Array.from({ length: points.length / 3 }, (_, i) => i);
  const remove = physics.addWalkable(physics.rapier.ColliderDesc.trimesh(points, indices));

  // A bright lip, alternating kerbs and three broad arrows point west, away from the road.
  for (let x = entryX; x > lipX; x -= 0.5) {
    for (const side of [-1, 1]) {
      const outer = side * half, inner = side * (half - 0.29);
      quad(Number.isInteger(x) ? amber : cream,
        deck(x, inner, 0.018), deck(x - 0.5, inner, 0.018),
        deck(x - 0.5, outer, 0.018), deck(x, outer, 0.018));
    }
  }
  for (const tip of [141, 138.5, 136]) {
    for (const side of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const p = (u: number, dx: number) => deck(tip + u + dx, side * u * 1.55, 0.03);
        const u = j / 4, v = (j + 1) / 4;
        quad(tip === 136 ? amber : cream, p(u, 0), p(v, 0), p(v, 0.68), p(u, 0.68));
      }
    }
  }
  for (let s = -half; s < half; s += 0.75) {
    quad(amber, deck(lipX, s, 0.02), deck(lipX, s + 0.75, 0.02),
      deck(lipX + 0.32, s + 0.75, 0.02), deck(lipX + 0.32, s, 0.02));
  }

  // Paint sits on the existing paving. No landing collider or gate posts across the lane.
  function mark(x: number, s: number): Point {
    // Clear the paved footway where it crosses the finish line.
    return [x, ground(x, z + s) + 0.083, z + s];
  }
  for (let i = -8; i < 8; i++) {
    const x = landX + i / 2;
    for (let j = -4; j < 4; j++) {
      const s = j / 2;
      const centre = i === -1 || i === 0;
      if (!centre && j !== -4 && j !== 3) continue;
      quad(centre ? ((i + j) % 2 ? navy : cream) : amber,
        mark(x + 0.5, s), mark(x, s), mark(x, s + 0.5), mark(x + 0.5, s + 0.5));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide });
  // Roads bias their depth by up to 0.4% of camera distance (roads/materials.ts).
  // Keep the checks visible at the apex without lifting the actual paint above the lane.
  extendMaterial(material, {
    key: 'roof-hop-finish',
    edit(shader) {
      shader.vertexShader = insertAfter(shader.vertexShader, 'project_vertex', `
        if (position.x < ${lipX.toFixed(1)}) {
          vec4 finish = projectionMatrix * vec4(mvPosition.xyz * 0.9955, 1.0);
          gl_Position.z = finish.z / finish.w * gl_Position.w;
        }
      `);
    },
  });
  const ramp = new Mesh(geometry, material);
  ramp.name = 'Beco da Levada · Roof hop';
  ramp.receiveShadow = true;
  scene.add(ramp);
  return () => {
    remove();
    ramp.removeFromParent();
    geometry.dispose();
    material.dispose();
  };
}
