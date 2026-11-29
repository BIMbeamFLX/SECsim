import { CatmullRomCurve3, DoubleSide, Group, LOD, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { PropAsset } from '../props/library';
import { ModelBuilder, rgb, type HullSpec } from './model';
import { createPassengerWake, updateWashBounds } from '../sea/passengerWake';
import { extendMaterial, insertAfter } from '../../../render/shader';
import { lampsOn } from '../sky/lighting';

const WHITE = rgb('#e7e7df'), NAVY = rgb('#293d56'), GLASS = rgb('#435c6a');
const TIMBER = rgb('#aa8a67'), ORANGE = rgb('#e17d3c');

/** Wheelhouse, emergency rafts and the open passenger deck of the 72 m ferry. */
function ferryTopDeck(m: ModelBuilder, roof: number) {
  // The wheelhouse glazing leans forward above a solid coaming.
  const z = 16;
  m.box(0, roof, z, 11.2, 0.95, 6.8, WHITE);
  m.box(0, roof + 0.95, z, 11.2, 1.2, 6.8, GLASS, 0.045, { topShiftZ: 0.32 });
  for (let i = -3; i <= 3; i++) {
    m.box(i * 1.46, roof + 0.95, z + 3.41, 0.11, 1.2, 0.07, WHITE, 0, { topShiftZ: 0.32 });
  }
  m.box(0, roof + 2.15, z + 0.32, 11.8, 0.22, 7.3, WHITE);
  m.tube([0, roof + 2.37, z], [0, roof + 5.7, z - 0.45], 0.24, 0.13, 8, WHITE);
  m.box(0, roof + 5.68, z - 0.45, 3.5, 0.2, 0.36, NAVY);

  // Canisters in cradles leave the centreline free between the bridge and funnel.
  for (const side of [-1, 1]) {
    const x = side * 4.6;
    for (const station of [-4, 0, 4]) {
      m.box(x, roof + 0.06, station, 1.0, 0.35, 1.55, NAVY);
      m.tube([x, roof + 0.76, station - 1], [x, roof + 0.76, station + 1], 0.48, 0.48, 10, WHITE);
      for (const band of [-0.55, 0.55]) {
        m.tube([x, roof + 0.76, station + band - 0.06], [x, roof + 0.76, station + band + 0.06],
          0.50, 0.50, 10, ORANGE, 0, false);
      }
    }
  }
  m.box(0, roof + 0.06, -21.4, 9.5, 0.18, 8.4, TIMBER);
  for (const x of [-2.65, 2.65]) {
    for (const row of [-23.4, -20.1]) {
      m.box(x, roof + 0.24, row, 2.6, 0.36, 0.48, NAVY);
      m.box(x, roof + 0.60, row, 3.0, 0.16, 0.72, WHITE);
      m.box(x, roof + 0.75, row - 0.3, 3.0, 0.48, 0.12, WHITE);
    }
  }
}

function vessel(cruise: boolean, l: number, b: number, cabinLights: { value: number }) {
  const m = new ModelBuilder();
  const freeboard = cruise ? 6 : 4.4;
  const hull: HullSpec = {
    length: l, beam: b, draft: 3.5, freeboard, sheerBow: 1.45, sheerStern: .1,
    transom: .82, widest: .45, bowPower: 3, sternPower: 3, bowRake: 3.5, sternRake: .4,
    stations: 22, profile: [[0,0],[.84,.22],[1,.49],[1,.83],[.96,1]],
    strips: [NAVY, NAVY, cruise ? NAVY : WHITE, WHITE].map(colour => ({colour, paint:0})),
  };
  m.hull(hull);
  m.deck(hull,.005,.995,.1,TIMBER,0,.96);
  const decks = cruise ? 5 : 3;
  for (let i=0; i<decks; i++) {
    const length = l*(.81-i*.053), width = b*(.94-i*.045);
    const y = freeboard+i*2.42;
    m.box(0,y,-2,width,2.42,length,WHITE);
    for (const side of [-1,1]) {
      for (let j=1; j<Math.floor(length/2.6); j++) {
        const x = side * (width * .5 + .035);
        const z = -2 - length * .5 + j * 2.6;
        const room = (Math.floor(j / 2) * 7 + i * 3 + side + 1) % 11;
        const glow = room < 3 ? 0 : 0.19 + 0.035 * room;
        m.quad([x,y+.73,z-.915], [x,y+.73,z+.915], [x,y+1.78,z+.915],
          [x,y+1.78,z-.915], [side,0,0], GLASS, glow);
      }
    }
    m.box(0,y+2.29,-2,width+.48,.19,length+.55,WHITE);
    const pane = width * 0.82 / 7;
    const front = -1.89 + length / 2;
    for (let j = -3; j <= 3; j++) {
      const left = (j - 0.5) * pane + 0.045, right = (j + 0.5) * pane - 0.045;
      m.quad([left,y+1.05,front], [right,y+1.05,front], [right,y+1.91,front],
        [left,y+1.91,front], [0,0,1], GLASS, (j + i + 4) % 5 === 0 ? 0.04 : 0.28);
    }
  }
  const roof = freeboard+decks*2.42;
  m.box(0,roof,-l*.17,b*.39,4.5,l*.095,cruise?NAVY:ORANGE,0,{topShiftZ:-1.1});
  m.box(0,roof+4.4,-l*.17-1.05,b*.4,.75,l*.096,NAVY);
  if (cruise) {
    for (const side of [-1,1]) for (let i=0;i<5;i++) {
      m.box(side*(b/2-.34),freeboard+3.1,-33+i*11,1.7,1.4,7.5,ORANGE,0,{topScaleZ:.82});
    }
  } else {
    ferryTopDeck(m, roof);
    // Follow the rising sheer on the exposed foredeck, from the saloon to the stem.
    for (const side of [-1, 1]) {
      let previous = ModelBuilder.hullPoint(hull, 0.85, hull.profile.length - 1, side);
      for (let i = 0; i <= 6; i++) {
        const [x, y, z] = ModelBuilder.hullPoint(hull, 0.85 + i * 0.024, hull.profile.length - 1, side);
        m.tube([x,y-0.12,z], [x,y+0.92,z], 0.06, 0.06, 5, WHITE);
        if (i > 0) {
          for (const height of [0.42, 0.92]) {
            m.tube([previous[0],previous[1]+height,previous[2]], [x,y+height,z],
              0.055, 0.055, 5, WHITE, 0, false);
          }
        }
        previous = [x,y,z];
      }
      const [, y, z] = ModelBuilder.hullPoint(hull, 0.91, hull.profile.length - 1, side);
      const x = side * 1.6;
      m.tube([x,y-0.13,z], [x,y+0.7,z], 0.35, 0.29, 10, NAVY);
      m.tube([x,y+0.69,z], [x,y+0.83,z], 0.4, 0.4, 10, NAVY);
    }
  }
  const material = extendMaterial(new MeshStandardMaterial({vertexColors:true,side:DoubleSide}), {
    key: 'passenger-cabin-lights',
    uniforms: { uCabinLights: cabinLights },
    edit(shader) {
      shader.vertexShader = insertAfter(shader.vertexShader, 'common',
        'attribute float paint; varying float vCabinGlow;');
      shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', 'vCabinGlow = paint;');
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'common',
        'uniform float uCabinLights; varying float vCabinGlow;');
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'emissivemap_fragment',
        'totalEmissiveRadiance += vec3(1.0, 0.67, 0.37) * vCabinGlow * uCabinLights;');
    },
  });
  const obj = new Mesh(m.geometry(), material);
  obj.name = cruise?'visiting-cruise-ship':'funchal-ferry';
  return obj;
}

function track(points: number[][]) {
  return new CatmullRomCurve3(points.map(([x,z])=>new Vector3(x,0,z)),false,'centripetal');
}

function cruiseLiner(asset: PropAsset, cabinLights: { value: number }): LOD {
  // The packed asset shares each named material between its two levels of detail.
  const brightness: Record<string, number> = {
    'Bridge front windows in white frame': 0.045,
    'White hull with portholes': 0.18,
    'Promenade glazing': 0.32,
    'Balcony cabin fronts': 0.52,
    'White deckhouse with windows': 0.42,
  };
  for (const { material } of asset.lods[0]) {
    const level = brightness[material.name];
    if (!level || !material.map) continue;
    extendMaterial(material, {
      key: 'liner-window-glow',
      uniforms: { uCabinLights: cabinLights, uDeckGlow: { value: level } },
      edit(shader) {
        shader.fragmentShader = insertAfter(shader.fragmentShader, 'common',
          'uniform float uCabinLights; uniform float uDeckGlow;');
        shader.fragmentShader = insertAfter(shader.fragmentShader, 'emissivemap_fragment', `
          // Blue glass and white paint are already filtered together in the albedo mipmaps.
          float pane = clamp((sampledDiffuseColor.b - sampledDiffuseColor.r) * 17.0, 0.0, 1.0);
          vec2 cabin = floor(vMapUv);
          float pick = fract(sin(dot(cabin, vec2(12.9898, 78.233))) * 4375.5453);
          float occupancy = smoothstep(0.22, 0.44, pick) * (0.55 + 0.45 * pick);
          totalEmissiveRadiance += vec3(1.0, 0.68, 0.40) * pane * occupancy * uDeckGlow * uCabinLights;
        `);
      },
    });
  }
  const ship = new LOD();
  ship.name = 'visiting-cruise-ship';
  asset.lods.forEach((parts, index) => {
    const deck = new Group();
    for (const part of parts) deck.add(new Mesh(part.geometry, part.material));
    ship.addLevel(deck, index === 0 ? 0 : 200, 0.10);
  });
  return ship;
}

/** Each visitor approaches through the eastern entrance, turns, berths, then clears the mole. */
export function passengerTraffic(wake = createPassengerWake(), liner?: PropAsset | null) {
  const cabinLights = { value: 0 };
  const visitors = [false,true].map(cruise => {
    const x = cruise ? 445 : 165, z = cruise ? 1587 : 1638;
    const turn = cruise ? [[x+40,z-135],[x-85,z-108],[x-103,z-47],[x-63,z-9]]
      : [[x+60,z-80],[x-44,z-64],[x-55,z-34],[x-32,z-8]];
    const routeIn=track([[2500,cruise?1910:1770],[1230,1554],[810,1525],...turn,[x,z]]);
    const exitLane = cruise ? [[600,1588],[815,1570]] : [[315,1621],[540,1620],[815,1605]];
    const routeOut=track([[x,z],[x+55,z-2],...exitLane,[1260,1610],[2500,cruise?1860:2050]]);
    const length = cruise ? 128 : 72, beam = cruise ? 20 : 13.8;
    const obj = cruise && liner ? cruiseLiner(liner,cabinLights) : vessel(cruise,length,beam,cabinLights);
    return {obj,routeIn,routeOut,period:1080,offset:cruise?740:200,length,beam};
  });
  const p = new Vector3(), t = new Vector3();
  const earlier = new Vector3(), heading = new Vector3();
  return {
    ships:visitors.map(v=>v.obj),
    update(seconds:number,sea:number,daylight = 1) {
      cabinLights.value = lampsOn(daylight);
      wake.hull.z = 0;
      for (const v of visitors) {
        const phase=(seconds+v.offset)%v.period/v.period;
        v.obj.visible=phase<.87;
        if (!v.obj.visible) continue;
        const outbound=phase>=.70, route=outbound?v.routeOut:v.routeIn;
        const f=outbound?Math.min(1,(phase-.70)/.17):Math.min(1,phase/.18);
        const u=outbound?f*f*(2-f):f*(1+f-f*f);
        route.getPointAt(u,p); route.getTangentAt(u,t);
        v.obj.position.set(p.x,sea,p.z);
        v.obj.rotation.y=Math.atan2(t.x,t.z);
        // Derivative of the eased arc-length progress, converted to metres per second.
        const rate = outbound ? f * (4 - 3 * f) : (1 - f) * (1 + 3 * f);
        if (rate > 0) {
          const speed = rate * route.getLength() / (v.period * (outbound ? .17 : .18));
          wake.pose.set(p.x, p.z, t.x, t.z);
          // On the packed liner the waterline reaches full beam 32 m behind its stem.
          wake.hull.set(v.length, v.beam, Math.min(speed / 8, 1), v.obj instanceof LOD ? 0.25 : 0);
          const halfHull = v.length * 0.5;
          const step = halfHull / route.getLength();
          for (let i = 1; i <= 2; i++) {
            const at = Math.max(0, u - i * step);
            route.getPointAt(at, earlier);
            route.getTangentAt(at, heading);
            earlier.addScaledVector(heading, -halfHull);
            wake.sternTrail.setComponent(2 * i - 2, earlier.x);
            wake.sternTrail.setComponent(2 * i - 1, earlier.z);
          }
          updateWashBounds(wake);
        }
      }
    },
    dispose() {
      wake.hull.z = 0;
      for (const { obj } of visitors) {
        obj.removeFromParent();
        if (obj instanceof Mesh) {
          obj.geometry.dispose();
          obj.material.dispose();
        }
      }
      liner?.dispose();
    },
  };
}
