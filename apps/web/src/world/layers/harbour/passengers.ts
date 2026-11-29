import { CatmullRomCurve3, DoubleSide, Group, LOD, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { PropAsset } from '../props/library';
import { ModelBuilder, rgb, type HullSpec } from './model';
import { createPassengerWake } from '../sea/passengerWake';

const WHITE = rgb('#e7e7df'), NAVY = rgb('#293d56'), GLASS = rgb('#435c6a');
const TIMBER = rgb('#aa8a67'), ORANGE = rgb('#e17d3c');

function vessel(cruise: boolean, l: number, b: number) {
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
        m.quad([x,y+.73,z-.915], [x,y+.73,z+.915], [x,y+1.78,z+.915],
          [x,y+1.78,z-.915], [side,0,0], GLASS);
      }
    }
    m.box(0,y+2.29,-2,width+.48,.19,length+.55,WHITE);
    m.box(0,y+1.05,-1.96+length/2,width*.82,.86,.14,GLASS);
  }
  const roof = freeboard+decks*2.42;
  m.box(0,roof,-l*.17,b*.39,4.5,l*.095,cruise?NAVY:ORANGE,0,{topShiftZ:-1.1});
  m.box(0,roof+4.4,-l*.17-1.05,b*.4,.75,l*.096,NAVY);
  if (cruise) {
    for (const side of [-1,1]) for (let i=0;i<5;i++) {
      m.box(side*(b/2-.34),freeboard+3.1,-33+i*11,1.7,1.4,7.5,ORANGE,0,{topScaleZ:.82});
    }
  } else {
    m.box(0,roof,-l*.32,b*.64,.35,l*.21,TIMBER);
    m.tube([0,roof,12],[0,roof+5,11.5],.18,.1,6,WHITE);
  }
  const obj = new Mesh(m.geometry(), new MeshStandardMaterial({vertexColors:true,side:DoubleSide}));
  obj.name = cruise?'visiting-cruise-ship':'funchal-ferry';
  return obj;
}

function track(points: number[][]) {
  return new CatmullRomCurve3(points.map(([x,z])=>new Vector3(x,0,z)),false,'centripetal');
}

function cruiseLiner(asset: PropAsset): LOD {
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
  const visitors = [false,true].map(cruise => {
    const x = cruise ? 445 : 165, z = cruise ? 1587 : 1638;
    const turn = cruise ? [[x+40,z-135],[x-85,z-108],[x-103,z-47],[x-63,z-9]]
      : [[x+60,z-80],[x-44,z-64],[x-55,z-34],[x-32,z-8]];
    const routeIn=track([[2500,cruise?1910:1770],[1230,1554],[810,1525],...turn,[x,z]]);
    const exitLane = cruise ? [[600,1588],[815,1570]] : [[315,1621],[540,1620],[815,1605]];
    const routeOut=track([[x,z],[x+55,z-2],...exitLane,[1260,1610],[2500,cruise?1860:2050]]);
    const length = cruise ? 128 : 72, beam = cruise ? 20 : 13.8;
    const obj = cruise && liner ? cruiseLiner(liner) : vessel(cruise,length,beam);
    return {obj,routeIn,routeOut,period:1080,offset:cruise?740:200,length,beam};
  });
  const p = new Vector3(), t = new Vector3();
  const earlier = new Vector3(), heading = new Vector3();
  return {
    ships:visitors.map(v=>v.obj),
    update(seconds:number,sea:number) {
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
          wake.hull.set(v.length, v.beam, Math.min(speed / 8, 1), 0);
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
