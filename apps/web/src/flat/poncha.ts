import {
  BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, type Scene, SphereGeometry, TorusGeometry,
} from 'three';
import type { Day } from '../calendar/days';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Left glass, right glass, or a little green hat for the mixer. Hits at 2.1, 3 and 3.9 s.
const shots: Record<Day, number[]> = {
  sunday: [-1], monday: [1], tuesday: [0],
  wednesday: [-1, 1], thursday: [1, -1], friday: [-1, 1, 0],
};
const pi = Math.PI, launch = 1.2, flight = .9;

/** Prediction buttons run left to right, including the whisk in the middle. */
export const LANDINGS = ['Left glass', 'Whisk', 'Right glass'] as const;
export function limeTarget(day: Day): number {
  return shots[day].at(-1)! + 1;
}

/** Set the three plates in table.ts. Time is absolute so a skipped frame never loses the lime. */
export function createPoncha(scene: Group | Scene, day: Day) {
  const route = shots[day];
  const root = new Group();
  root.name = 'poncha';
  scene.add(root);
  const enamel = new MeshStandardMaterial({ vertexColors: true, roughness: .42 });
  const led = new MeshBasicMaterial({ vertexColors: true });
  const parts: BufferGeometry[] = [];
  const shapes = new Set<BufferGeometry>();
  function add(g: BufferGeometry, hex: number, x = 0, y = 0, z = 0): void {
    const rgb = new Color(hex);
    const values = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < values.length; i += 3) rgb.toArray(values, i);
    g.setAttribute('color', new Float32BufferAttribute(values, 3));
    parts.push(g.translate(x, y, z));
  }
  function bake(name: string, glow = false) {
    const geometry = mergeGeometries(parts);
    shapes.add(geometry);
    for (const g of parts) g.dispose();
    parts.length = 0;
    const mesh = new Mesh(geometry, glow ? led : enamel);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = !glow;
    root.add(mesh);
    return mesh;
  }
  const ring = (r: number, w: number) => new TorusGeometry(r, w, 6, 24).rotateX(pi / 2);
  const ball = (r: number) => new SphereGeometry(r, 14, 10);
  const drum = (r: number, h: number) => new CylinderGeometry(r, r, h, 24);
  const amber = 0xff9417, foam = 0xfff4ca, glass = 0xbdecf2, ink = 0x163444;

  // Low tumblers with thick glass feet, bright menisci and a twist of peel.
  add(drum(.058, .014), glass, 0, .007);
  add(new CylinderGeometry(.065, .055, .112, 24), amber, 0, .07);
  add(drum(.065, .008), 0xffcf47, 0, .13);
  add(ring(.066, .005), glass, 0, .136);
  add(new BoxGeometry(.008, .073, .004).rotateX(.09), foam, -.024, .079, .056);
  add(new TorusGeometry(.028, .008, 6, 18, 4.5).rotateZ(-.5), 0xff6e0f, .057, .14);
  const tumbler = bake('poncha-glass');
  const glasses = [tumbler, tumbler.clone(), tumbler.clone()];
  root.add(glasses[1], glasses[2]);
  glasses.forEach((cup, i) => {
    cup.position.set((i - 1) * .4, .788, i === 1 ? -.22 : .18);
    cup.rotation.y = i === 0 ? pi : 0;
    add(ring(.103, .004), 0x288992, cup.position.x, .789, cup.position.z);
  });

  // Give the existing orange pot a visor, ears and an enamel lip.
  add(ring(.149, .009), ink, 0, .93, .12);
  add(drum(.14, .005), 0xffbc36, 0, .932, .12);
  add(ball(.1).scale(1, .48, .29), ink, 0, .857, .253);
  for (const sign of [-1, 1]) {
    add(new TorusGeometry(.035, .011, 6, 14), ink, sign * .155, .87, .12);
    add(ball(.005), foam, sign * .078, .858, .271);
  }
  bake('poncha-tray');
  for (const sign of [-1, 1]) {
    add(ball(.017).scale(.84, 1.42, .5), 0x3bfcca, sign * .035);
    add(ball(.006), 0xffffff, sign * .035 - .004, .009, .007);
  }
  const eyes = bake('poncha-lgtm', true);
  add(drum(.016, .33), 0xbd6e32, 0, .128);
  for (const y of [.054, .075, .24, .275]) add(drum(.023, .012), 0x71351d, 0, y);
  add(ball(.033), 0xe39845, 0, .282);
  add(new BoxGeometry(.105, .035, .028), 0xad5623, 0, .008);
  const whisk = bake('poncha-mixer');
  whisk.position.set(0, .934, .12);

  // Show the cut face as it tumbles, with pale pith between the segments.
  add(new SphereGeometry(.065, 18, 12, pi, pi), 0x479917);
  add(drum(.065, .012).rotateX(pi / 2), 0x479917, 0, 0, .004);
  add(drum(.057, .005).rotateX(pi / 2), foam, 0, 0, .012);
  for (let i = 0; i < 7; i++) {
    add(new CylinderGeometry(.05, .05, .004, 6, 1, false, i * 2 * pi / 7, .8)
      .rotateX(pi / 2), i % 2 ? 0xc3ed2e : 0x9bdd28, 0, 0, .016);
  }
  add(ball(.018).scale(1.7, .6, .55).rotateZ(.66), 0x559d26, .021, .068);
  const lime = bake('poncha-lime');
  for (let i = 0; i < 9; i++) {
    const angle = i * 2 * pi / 9;
    add(ball(.012).scale(1, 1.6, 1), i % 3 ? amber : foam,
      .115 * Math.cos(angle), .05 * Math.sin(4 * angle), .115 * Math.sin(angle));
  }
  const spray = bake('poncha-splash');

  function step(seconds: number): void {
    const t = Math.max(0, seconds);
    const wind = Math.min(1, t / launch);
    const stir = wind < 1 ? .56 * Math.sin(pi * wind) : 0;
    // The mixer rests against the rim. Spin around its own shaft, then sweep it in a circle.
    const lean = .5 * Math.max(0, 1 - 3 * wind) ** 2;
    whisk.rotation.set(stir * Math.cos(18 * wind), 25 * wind,
      lean + stir * Math.sin(18 * wind), 'ZXY');
    for (const cup of glasses) cup.rotation.z = 0;
    spray.visible = false;
    for (let i = 0; i < route.length; i++) {
      const u = (t - launch) / flight - i - 1;
      if (u < 0 || u >= 1) continue;
      const hit = route[i], wobble = (1 - u) ** 3 * Math.sin(u * 21);
      if (!hit) whisk.rotation.z = .48 * wobble;
      else {
        glasses[hit + 1].rotation.z = -.26 * hit * wobble;
        if (u < .6) {
          const s = u / .6;
          spray.visible = true;
          spray.position.set(.4 * hit, .918 + .73 * s * (1 - s), .18);
          spray.scale.set(.45 + s, Math.sin(pi * s), .45 + s);
        }
      }
    }

    const leg = Math.min(route.length - 1, Math.floor((t - launch) / flight));
    const end = route.at(-1)!;
    if (leg < 0 || (t >= launch + route.length * flight && !end)) {
      lime.position.set(0, .373, 0).applyQuaternion(whisk.quaternion).add(whisk.position);
    } else if (t >= launch + route.length * flight) {
      const cup = glasses[end + 1];
      lime.position.set(0, .158, 0).applyQuaternion(cup.quaternion).add(cup.position);
    } else {
      const u = (t - launch) / flight - leg;
      const a = route[leg - 1] ?? 0, b = route[leg];
      const y0 = a ? .946 : 1.307, y1 = b ? .946 : 1.307;
      lime.position.set(.4 * (a + (b - a) * u),
        y0 + (y1 - y0) * u + 1.92 * u * (1 - u),
        .12 + .06 * (Math.abs(a) * (1 - u) + Math.abs(b) * u));
    }
    const turns = Math.max(0, Math.min(route.length, (t - launch) / flight));
    lime.rotation.set(-.38 + turns * 2 * pi, 0, turns * 2 * pi - .28);
    eyes.position.set(lime.position.x * .037, .846 + .029 * (lime.position.y - .95), .281);
    eyes.scale.y = 1 - .9 * Math.max(0, 1 - Math.abs(t - 1.1) * 12);
  }
  step(-1);
  return {
    hits: route.map((_, i) => launch + flight * (i + 1)),
    step,
    dispose(): void {
      root.removeFromParent();
      for (const shape of shapes) shape.dispose();
      enamel.dispose();
      led.dispose();
    },
  };
}
