import { BufferAttribute, Mesh, type Material, type Object3D } from 'three';
import { ModelBuilder, rgb, type V3 } from '../harbour/model';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { extendMaterial, insertAfter } from '../../../render/shader';

/** Harbour-facing outcrop and battered masonry against the surveyed north curtain. */
export function dressMolheCurtain(scene: Object3D): void {
  const wall = scene.getObjectByName('SOLID_Curtainw746954604');
  const materials = new Map<string, Material>();
  wall?.traverse(node => {
    const mesh = node as Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material)) materials.set(mesh.material.name, mesh.material);
  });
  const masonry = materials.get('Salt-weathered basalt');
  const basalt = materials.get('Architectural colour');
  if (!masonry || !basalt) return;
  // North wall runs from (-14.44, 1738.46) to (-58.33, 1746.45).
  const point = (x: number, y: number, depth: number): V3 =>
    [x, y, 1738.46 - (x + 14.44) * .182 - depth];
  const slope = new ModelBuilder();
  const stone = rgb('#ddcfc0');
  const a = point(-53, .1, 2.8), b = point(-33, .1, 2.8);
  const c = point(-33, 10.7, .65), d = point(-53, 1.3, .65);
  slope.quad(a, b, c, d, [0, 0, -1], stone);
  slope.quad(d, c, point(-33, 10.7, -.2), point(-53, 1.3, -.2), [0, 1, 0], stone);
  slope.quad(b, point(-33, .1, -.2), point(-33, 10.7, -.2), c, [1, 0, 0], stone);
  const geometry = slope.geometry();
  const position = geometry.getAttribute('position');
  const uv = [];
  for (let i = 0; i < position.count; i++) uv.push(position.getX(i) / 4, -position.getY(i) / 4);
  geometry.setAttribute('uv', new BufferAttribute(Float32Array.from(uv), 2));
  const buttress = new Mesh(geometry, masonry);
  buttress.name = 'SOLID_MolheButtress';

  const outcrop = new ModelBuilder();
  const sections = [[-24, 1.3, .4], [-22, 5.5, 1.4], [-19.6, 8.8, 2.4],
    [-17.2, 8, 2.2], [-15.4, 9.7, 2.7], [-12.8, 7.5, 1.7], [-10.5, 3.4, 1.1]];
  const colours = ['#605852', '#776c60', '#514d4a', '#6e675c', '#57514c'];
  const ribs = sections.map(([x, h, depth]) => [
    point(x, .05, depth + .7), point(x + .45, h * .50, depth + .3),
    point(x, h, .55), point(x, h + .25, -1.8),
  ]);
  for (let i = 1; i < ribs.length; i++) {
    for (let j = 0; j < 3; j++) {
      const p = ribs[i - 1], q = ribs[i];
      const facing: V3 = j === 2 ? [0, 1, 0] : [0, 0, -1];
      outcrop.triangle(p[j], q[j], p[j+1], facing, rgb(colours[(i+j)%5]));
      outcrop.triangle(p[j+1], q[j], q[j+1], facing, rgb(colours[(i+j+1)%5]));
    }
  }
  const rockFinish = extendMaterial(basalt.clone(), {
    key: 'molhe-volcanic-fissures',
    edit(shader) {
      shader.vertexShader = insertAfter(shader.vertexShader, 'common', 'varying vec2 rockFace;');
      shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex',
        'rockFace = vec2(position.x + 0.25 * (position.z - 1740.0), position.y);');
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'common', NOISE_GLSL + 'varying vec2 rockFace;');
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'color_fragment', `
        float grain = secFbm2(rockFace * 3.8);
        float bedding = secNoise2(rockFace * vec2(1.3, 0.55));
        float seam = abs(fract(rockFace.x * 0.76 - 0.24 * rockFace.y + bedding + grain * 0.33) - 0.5);
        float split = 1.0 - smoothstep(0.012, 0.055 + fwidth(seam), seam);
        diffuseColor.rgb *= vec3(0.87, 0.91, 0.98) * (0.24 + 1.30 * grain + 0.32 * bedding - 0.38 * split);
      `);
    },
  });
  const rock = new Mesh(outcrop.geometry(), rockFinish);
  rock.name = 'SOLID_MolheOutcrop';
  scene.add(buttress, rock);
}
