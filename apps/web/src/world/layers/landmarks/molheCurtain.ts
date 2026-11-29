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
  // The pale bay projects from the upper pavilion above the buttress. Its east side
  // ends before the lift. The rear meets the existing pavilion façade.
  const bay = new ModelBuilder();
  const west = -43, east = -31.8, sill = 11.15, roof = 17.36, front = .42, rear = -7.4;
  const lime = rgb('#ddcfaf'), reveal = rgb('#948774'), glass = rgb('#353c3d');
  const windowRows = [
    { bottom: 11.65, top: 12.57, left: -36, right: -35.2 },
    { bottom: 13.3, top: 14.52, left: -34.7, right: -33.72 },
    { bottom: 15.9, top: 16.36, left: -34.65, right: -33.82 },
  ];
  const face = (x0: number, x1: number, y0: number, y1: number) =>
    bay.quad(point(x0,y0,front), point(x1,y0,front), point(x1,y1,front),
      point(x0,y1,front), [0,0,-1], lime);
  let base = sill;
  for (const {bottom, top, left, right} of windowRows) {
    face(west, east, base, bottom);
    face(west, left, bottom, top);
    face(right, east, bottom, top);
    const opening = [[left,bottom], [right,bottom], [right,top], [left,top]];
    const lip = opening.map(([x,y]) => point(x,y,front));
    const inset = opening.map(([x,y]) => point(x,y,front - .20));
    const normals: V3[] = [[0,1,0], [-1,0,0], [0,-1,0], [1,0,0]];
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      bay.quad(lip[i], lip[next], inset[next], inset[i], normals[i], reveal);
    }
    bay.quad(inset[0], inset[1], inset[2], inset[3], [0,0,-1], glass);
    base = top;
  }
  face(west, east, base, roof);
  for (const x of [west, east]) {
    bay.quad(point(x,sill,front), point(x,roof,front), point(x,roof,rear),
      point(x,sill,rear), [x === west ? -1 : 1,0,0], lime);
  }
  bay.quad(point(west,roof,front), point(east,roof,front), point(east,roof,rear),
    point(west,roof,rear), [0,1,0], lime);
  bay.quad(point(west,sill,rear), point(east,sill,rear), point(east,roof,rear),
    point(west,roof,rear), [0,0,1], lime);
  bay.quad(point(west,sill,front), point(east,sill,front), point(east,sill,rear),
    point(west,sill,rear), [0,-1,0], reveal);
  const pavilionBay = new Mesh(bay.geometry(), basalt);
  pavilionBay.name = 'SOLID_MolhePavilionBay';
  scene.add(pavilionBay);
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
  // The exposed shoulder climbs towards the east, with a broken ledge at mid-height.
  const sections = [[-25, .3, .2], [-24, 2.7, .7], [-22.8, 4.1, 1.2], [-21, 4.4, 1.6],
    [-20.3, 5.6, 1.3], [-18.6, 6.1, 1.9], [-17.4, 7.7, 1.6], [-16.2, 8.1, 2.1],
    [-15.3, 9.5, 2.4], [-14, 9.3, 1.9], [-12.8, 8.7, 1.6], [-11.6, 6.9, 1.2],
    [-10.7, 4.5, 1], [-9.6, 3.9, .7], [-8.8, .2, .2]];
  const colours = ['#44413e', '#47443f', '#49453f', '#504a42', '#474440'];
  const ribs = sections.map(([x, h, depth]) => [
    point(x, .05, depth + .7), point(x + .16, h * .37, depth + .48),
    point(x - .12, h * .46, depth + .12), point(x + .08, h * .71, depth),
    point(x, h, .36), point(x, h + .14, -1.8),
  ]);
  for (let i = 1; i < ribs.length; i++) {
    for (let j = 0; j < ribs[i].length - 1; j++) {
      const p = ribs[i - 1], q = ribs[i];
      const facing: V3 = j === p.length - 2 ? [0, 1, 0] : [0, 0, -1];
      const tone = rgb(colours[(i + j) % colours.length]);
      outcrop.triangle(p[j], q[j], p[j+1], facing, tone);
      outcrop.triangle(p[j+1], q[j], q[j+1], facing, tone);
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
