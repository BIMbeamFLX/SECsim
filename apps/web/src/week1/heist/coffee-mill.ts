import {
  BoxGeometry, CylinderGeometry, type Group, MathUtils, Mesh, MeshStandardMaterial, TorusGeometry,
} from 'three';
import { merge, tint } from '../../cinematic/scenes/office/kit';

/** Three rigid pieces on the counter, all owned and freed by the stall. Metres above the wood. */
export function installCoffeeMill(counter: Group) {
  const enamel = 0x116560;
  const brass = 0xf1ae58;
  const dark = 0x27221e;
  const metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.22 });
  const body = new Mesh(merge([
    tint(new BoxGeometry(0.27, 0.035, 0.265).translate(0, 0.018, 0), dark),
    tint(new BoxGeometry(0.235, 0.275, 0.225).translate(0, 0.17, 0), enamel),
    tint(new BoxGeometry(0.247, 0.014, 0.238).translate(0, 0.307, 0), brass),
    tint(new CylinderGeometry(0.133, 0.061, 0.119, 16).translate(0, 0.372, 0), enamel),
    tint(new CylinderGeometry(0.14, 0.14, 0.014, 16).translate(0, 0.436, 0), brass),
    tint(new CylinderGeometry(0.129, 0.129, 0.012, 16).translate(0, 0.439, 0), 0x422616),
    tint(new CylinderGeometry(0.034, 0.034, 0.054, 14).rotateX(Math.PI / 2)
      .translate(0, 0.218, 0.131), dark),
  ]), metal);
  body.position.set(0, 0.92, 0.022);
  const wheel = new Mesh(merge([
    tint(new TorusGeometry(0.113, 0.012, 6, 28), brass),
    ...[0, 1, 2].map((i) => tint(new BoxGeometry(0.22, 0.014, 0.015)
      .rotateZ(i * Math.PI / 3), brass)),
    tint(new CylinderGeometry(0.024, 0.024, 0.05, 12).rotateX(Math.PI / 2), enamel),
    tint(new CylinderGeometry(0.014, 0.014, 0.07, 10).rotateX(Math.PI / 2)
      .translate(0.106, 0, 0.032), 0x682919),
  ]), metal);
  wheel.name = 'coffee-flywheel';
  wheel.position.set(0, 0.218, 0.164);
  const drawer = new Mesh(merge([
    tint(new BoxGeometry(0.183, 0.055, 0.19), 0xb56b37),
    tint(new BoxGeometry(0.165, 0.004, 0.168).translate(0, 0.029, 0), 0x452412),
    tint(new BoxGeometry(0.076, 0.016, 0.023).translate(0, 0, 0.104), brass),
  ]), metal);
  drawer.name = 'ground-coffee';
  drawer.position.set(0, 0.063, 0.024);
  body.add(wheel, drawer);
  counter.add(body);

  // A sale starts a single grind. Use absolute phases so a long frame still ends at rest.
  let elapsed = Infinity;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  return {
    grind() { elapsed = 0; },
    tick(dt: number) {
      if (!Number.isFinite(elapsed)) return;
      elapsed = reduced?.matches ? 3 : elapsed + Math.max(0, dt);
      const t = Math.min(1, elapsed / 2.1);
      wheel.rotation.z = -Math.PI * 8 * MathUtils.smoothstep(t, 0, 1);
      drawer.position.z = 0.024 + 0.117 * MathUtils.smoothstep(elapsed, 1.95, 2.47);
      if (elapsed >= 2.47) elapsed = Infinity;
    },
  };
}
