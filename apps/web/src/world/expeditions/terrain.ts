import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
} from 'three';
import { ASSET_BASE } from '../../assets';
import baked from './relief.json';

export type ReliefId = keyof typeof baked.sites;
const axis = baked.axis;
const cache = new Map<ReliefId, Int16Array>();

function raster(id: ReliefId) {
  let values = cache.get(id);
  if (!values) {
    const bytes = Uint8Array.from(atob(baked.sites[id]), (s) => s.charCodeAt(0));
    const data = new DataView(bytes.buffer);
    values = Int16Array.from({ length: bytes.length / 2 }, (_, i) => data.getInt16(i * 2, true));
    cache.set(id, values);
  }
  return values;
}

function interval(m: number) {
  let low = 0,
    high = axis.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (axis[mid] <= m) low = mid;
    else high = mid;
  }
  return low;
}

/** Bilinear real elevation, relative to sea level, in the local sightline frame of the site. */
export function elevation(id: ReliefId, x: number, z: number) {
  // The mast stands on the upper trail shoulder below the radar enclosure.
  // Looking northwest from the summit itself hides the valleys behind the round crown.
  if (id === 'arieiro') {
    x -= 49;
    z -= 67;
  }
  const values = raster(id),
    n = axis.length;
  const i = interval(x),
    j = interval(z),
    u = (x - axis[i]) / (axis[i + 1] - axis[i]),
    v = (z - axis[j]) / (axis[j + 1] - axis[j]);
  const a = values[j * n + i] * (1 - u) + values[j * n + i + 1] * u;
  const b = values[(j + 1) * n + i] * (1 - u) + values[(j + 1) * n + i + 1] * u;
  return a + (b - a) * v;
}
const clamp = (n: number) => Math.min(1, Math.max(0, n));
function blend(a: number, b: number, t: number) {
  const u = clamp(t);
  return a + (b - a) * u * u * (3 - 2 * u);
}
function irregular(x: number, z: number) {
  return (
    Math.sin(x * 0.71 + z * 0.31) * 0.33 +
    Math.cos(x * 0.29 - z * 0.57) * 0.27 +
    Math.sin(x * 0.13 + z * 0.43) * 0.42
  );
}
function mountain(id: ReliefId) {
  return id === 'arieiro' || id === 'ridge' || id === 'ruivo';
}

/** Ease the measured shoulder into a narrow strip of walkable scree at the station. */
export function surface(id: ReliefId, x: number, z: number) {
  const h = elevation(id, x, z);
  if (!mountain(id)) return h < 1.4 ? -8 : h;
  const raw = h - elevation(id, 0, 0);
  const edge = Math.hypot(Math.max(0, Math.abs(x) - 2.5), Math.max(0, Math.abs(z) - 16));
  const shoulder = raw + irregular(x, z) * 1.1;
  return blend(0, shoulder, edge / 12);
}

/** One continuous terrain mesh. Near-field sampling keeps grit and basalt on the same slope. */
export function landform(world: Group, id: ReliefId) {
  const fine = mountain(id) ? Array.from({ length: 81 }, (_, i) => (i - 40) * 1.5) : [];
  const steps = [...new Set([...axis, ...fine])].sort((a, b) => a - b);
  const vertices: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const stone = new Color(),
    earth = new Color(),
    path = new Color(0x9a8a77);
  const sandy = id === 'ponta',
    urban = id === 'funchal';
  const low = new Color(sandy ? 0x986752 : urban ? 0x768168 : 0x72695c);
  const high = new Color(sandy ? 0xb78c6c : urban ? 0x4f6955 : 0x776e69);
  const n = steps.length;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = steps[i],
        z = steps[j],
        y = surface(id, x, z);
      const dx = (elevation(id, x + 8, z) - elevation(id, x - 8, z)) / 16;
      const dz = (elevation(id, x, z + 8) - elevation(id, x, z - 8)) / 16;
      const slope = Math.hypot(dx, dz);
      const noise = irregular(x, z);
      vertices.push(x, y, z);
      const streak = Math.sin(x * 0.012 + z * 0.014 + y * 0.115) * 0.5 + 0.5;
      stone.copy(low).lerp(high, clamp(0.14 + slope * 0.54 + streak * 0.31));
      earth.setHex(urban ? 0x637650 : sandy ? 0xa28858 : 0x77765a);
      stone.lerp(earth, clamp((0.85 - slope) * 0.7 + noise * 0.2));
      if (urban) stone.lerp(earth.setHex(0x908c7d), clamp((170 - y) / 170) * 0.87);
      if (mountain(id)) {
        const distance = Math.max(
          Math.abs(x + 0.37 * Math.sin(z * 0.21)) * 0.9,
          Math.abs(z) * 0.095,
        );
        stone.lerp(path, clamp((2.6 - distance) * 0.7));
      }
      stone.multiplyScalar(0.93 + noise * 0.1 + streak * 0.035);
      colors.push(stone.r, stone.g, stone.b);
      uv.push(x * 0.11 + y * 0.055, z * 0.11 + y * 0.09);
      if (i && j) {
        const c = j * n + i;
        indices.push(c - n - 1, c - 1, c, c - n - 1, c, c - n);
      }
    }
  const geom = new BufferGeometry();
  geom.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geom.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geom.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const material = new MeshStandardMaterial({ roughness: 1, vertexColors: true });
  // Keep dark basalt legible in starlight without turning loose rocks into pale cutouts.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vRockMetres;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvRockMetres=position;',
    );
    shader.fragmentShader =
      `
      varying vec3 vRockMetres;
      float rockHash(vec2 p){vec3 q=fract(p.xyx*vec3(.11369,.10429,.12987));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}
      float rockNoise(vec2 p){
        vec2 c=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(rockHash(c),rockHash(c+vec2(1,0)),f.x),mix(rockHash(c+vec2(0,1)),rockHash(c+1.),f.x),f.y);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `vec4 bareRock=diffuseColor;
       #include <map_fragment>
       diffuseColor=mix(bareRock,diffuseColor,.49);
       vec2 ground=vRockMetres.xz+vRockMetres.y*vec2(.44,.78);
       float grain=rockNoise(ground*2.)*.44 + rockNoise(ground*9.7)*.31 + rockNoise(ground*31.4)*.25;
       float veins=rockNoise(ground*vec2(.6,2.1)+grain*.61);
       float closeRange=1.-smoothstep(28.,105.,distance(vRockMetres,cameraPosition));
       diffuseColor.rgb*=mix(1.,.60+.56*grain+.32*smoothstep(.18,.73,veins),closeRange);
      `,
    );
  };
  const mesh = new Mesh(geom, material);
  mesh.name = 'terrain-' + id;
  world.add(mesh);
  if (typeof document !== 'undefined' && mountain(id)) {
    new TextureLoader().load(
      ASSET_BASE + 'assets/textures/basalt_rock/diff_512.jpg',
      (texture) => {
        if (!mesh.parent) {
          texture.dispose();
          return;
        }
        texture.colorSpace = SRGBColorSpace;
        texture.wrapS = texture.wrapT = RepeatWrapping;
        material.map = texture;
        material.color.setHex(0xf6eeec);
        material.needsUpdate = true;
      },
      undefined,
      () => {},
    );
  }
  return material;
}

/** Irregular slabs and loose grit with worn, chipped faces, batched into a single draw. */
export function scree(world: Group, id: ReliefId, seed: number, basalt: MeshStandardMaterial) {
  const vertices: number[] = [],
    colors: number[] = [];
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const shade = new Color();
  for (let i = 0; i < 900; i++) {
    const x = (random() - 0.5) * 65,
      z = (random() - 0.5) * 76;
    const edge = Math.abs(x + 0.5 * Math.sin(z * 0.18));
    const scale = edge < 2.8 ? 0.018 + random() * 0.065 : 0.06 + Math.pow(random(), 3) * 1.45;
    const y = surface(id, x, z) - scale * 0.14,
      rotation = random() * 6.28,
      sides = 5 + Math.floor(random() * 3);
    shade.setHex(random() > 0.6 ? 0x65605c : 0x80776a).multiplyScalar(0.7 + random() * 0.55);
    const ring: number[][] = [],
      upper: number[][] = [];
    for (let side = 0; side < sides; side++) {
      const a = rotation + (side * 2 * Math.PI) / sides;
      const dx = scale * (0.72 + 0.42 * random()) * Math.cos(a);
      const dz = scale * (0.58 + 0.25 * random()) * Math.sin(a);
      const foot = surface(id, x + dx, z + dz);
      // A fracture leaves a steep lip on one side and a low, worn toe on the other.
      const lip = (1 + Math.cos(a - rotation)) / 2;
      const shoulder = 0.46 + lip * 0.43;
      const crownX = x + dx * shoulder, crownZ = z + dz * shoulder;
      const crown = surface(id, crownX, crownZ);
      ring.push([x + dx, foot - scale * 0.32 - 0.035, z + dz]);
      upper.push([crownX, crown + scale * (0.08 + 0.23 * lip + 0.18 * random()), crownZ]);
    }
    const top = [x + 0.14 * scale, y + scale * 0.49, z];
    for (let side = 0; side < sides; side++) {
      const b = (side + 1) % sides;
      const tint = 0.83 + random() * 0.17;
      vertices.push(
        ...ring[side],
        ...upper[side],
        ...ring[b],
        ...ring[b],
        ...upper[side],
        ...upper[b],
        ...upper[b],
        ...upper[side],
        ...top,
      );
      for (let v = 0; v < 9; v++) colors.push(shade.r * tint, shade.g * tint, shade.b * tint);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  // Project each chipped face in metres. Even the steep sides retain a readable grain.
  const uv = new Float32Array((vertices.length / 3) * 2);
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i], y = vertices[i + 1], z = vertices[i + 2];
    const index = (i / 3) * 2;
    uv[index] = x * 0.65 + y * 0.36;
    uv[index + 1] = z * 0.65 + y * 0.52;
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const mesh = new Mesh(g, basalt);
  mesh.name = 'loose-basalt';
  world.add(mesh);
  // Low tufts sprout in clustered pockets between stones. The kept path stays bare.
  const blades: number[] = [],
    leafColors: number[] = [];
  for (let clump = 0; clump < 200; clump++) {
    const x = (random() - 0.5) * 49,
      z = (random() - 0.5) * 69;
    if (Math.abs(x) < 3.2) continue;
    const size = 0.11 + random() * 0.34;
    for (let blade = 0; blade < 12; blade++) {
      const angle = ((blade + random()) * Math.PI) / 6 + z,
        radial = Math.sqrt(random()),
        cos = Math.cos(angle), sin = Math.sin(angle);
      const dx = x + cos * radial * size * 0.19,
        dz = z + sin * radial * size * 0.19,
        y = surface(id, dx, dz);
      const h = size * (0.7 + random() * 0.65 - 0.35 * radial),
        w = size * (0.022 + random() * 0.032),
        spread = size * (0.12 + 0.67 * radial);
      blades.push(
        dx - sin * w,
        y - 0.025,
        dz + cos * w,
        dx + sin * w,
        y - 0.025,
        dz - cos * w,
        dx + cos * spread + h * 0.22,
        y + h,
        dz + sin * spread,
      );
      shade.setHex(random() > 0.5 ? 0xab9962 : 0x958f59);
      for (const light of [0.33, 0.33, 1]) leafColors.push(shade.r * light, shade.g * light, shade.b * light);
    }
  }
  const leaves = new BufferGeometry();
  leaves.setAttribute('position', new Float32BufferAttribute(blades, 3));
  leaves.setAttribute('color', new Float32BufferAttribute(leafColors, 3));
  leaves.computeVertexNormals();
  world.add(new Mesh(leaves, new MeshStandardMaterial({ vertexColors: true, side: DoubleSide })));
}

/** Oriented roof masses measured from the OSM footprints used in the main bay. */
export function portTown(world: Group) {
  landform(world, 'funchal');
  const houses = baked.buildings,
    dummy = new Object3D(),
    tint = new Color();
  const walls = new InstancedMesh(
    new BoxGeometry(),
    new MeshStandardMaterial({ roughness: 1 }),
    houses.length,
  );
  walls.material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 vFacade;\nvarying float vWall;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float span=abs(normal.x)>.6?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz);
      vFacade=uv*vec2(max(1.,floor(span/4.1)),max(1.,floor(length(instanceMatrix[1].xyz)/3.5)));
      vWall=1.-abs(normal.y);
    `,
    );
    shader.fragmentShader = 'varying vec2 vFacade;\nvarying float vWall;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec2 pane=abs(fract(vFacade)-.5);
      vec2 edge=clamp(fwidth(vFacade),.015,.5);
      vec2 glass=1.-smoothstep(vec2(.17,.25)-edge,vec2(.17,.25)+edge,pane);
      float strength=vWall*(1.-smoothstep(.23,.85,max(edge.x,edge.y)));
      diffuseColor.rgb*=1.-.55*glass.x*glass.y*strength;
    `,
    );
  };
  const roofs = new InstancedMesh(
    new PlaneGeometry(1, 1),
    new MeshStandardMaterial({ roughness: 1 }),
    houses.length * 2,
  );
  let count = 0;
  for (const [i, [x, z, width, depth, height, angle, isFlat]] of houses.entries()) {
    const h = elevation('funchal', x, z),
      yaw = (angle * Math.PI) / 180;
    dummy.rotation.set(0, yaw, 0);
    dummy.position.set(x, h + height * 0.42, z);
    dummy.scale.set(width, height * 1.16, depth);
    dummy.updateMatrix();
    walls.setMatrixAt(i, dummy.matrix);
    walls.setColorAt(i, tint.setHex([0xd1c5b0, 0xd5cfc3, 0xc7b99d, 0xc9c4b1][i % 4]));
    const pitch = isFlat ? 0.045 : 0.35;
    for (const side of [-1, 1]) {
      const dz = (side * depth) / 4;
      dummy.position.set(
        x + Math.sin(yaw) * dz,
        h + height + depth * Math.tan(pitch) * 0.25,
        z + Math.cos(yaw) * dz,
      );
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(-Math.PI / 2 + side * pitch, yaw, 0);
      dummy.scale.set(width + 0.8, (depth + 0.65) / (2 * Math.cos(pitch)), 1);
      dummy.updateMatrix();
      roofs.setMatrixAt(count, dummy.matrix);
      roofs.setColorAt(
        count++,
        tint.setHex(isFlat ? 0xb5ab98 : [0xa56853, 0xad7053, 0xb67d63][i % 3]),
      );
    }
  }
  walls.name = 'bay-footprints';
  roofs.name = 'bay-rooftops';
  world.add(walls, roofs);
}
