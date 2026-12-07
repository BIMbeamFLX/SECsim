import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  AIRLINER,
  airfoil,
  createAirliner,
  fuselageSection,
  mirrorX,
} from '../src/cinematic/assets/airliner';
import { offRunway, runwayFrameOf } from '../src/cinematic/scenes/approach/airport';
import { densify, GeometryWriter } from '../src/cinematic/scenes/approach/build';
import {
  CLIMB,
  createFlight,
  DEFAULT_RUNWAY,
  FLIGHT,
  glideHeight,
  ROUTE_SHOTS,
  runwayAxes,
  runwaySurface,
} from '../src/cinematic/scenes/approach/flight';
import {
  type AirportData,
  AirportFormatError,
  fromBay,
  parseAirport,
  runwayStation,
  toBay,
} from '../src/cinematic/scenes/approach/format';
import { CLOUD_DECK, cutBackdrop, placeDeckPuffs } from '../src/cinematic/scenes/approach/sky';
import { createRng } from '../src/util/random';

const flight = createFlight(DEFAULT_RUNWAY);
const deg = (rad: number): number => (rad * 180) / Math.PI;

function airportDoc(): Record<string, unknown> {
  return {
    version: 1,
    placement: { frame: 'bay', offset_m: { x: 13000, z: -4000 }, scale_x: 1.0004 },
    runway: {
      ref: '05/23',
      width_m: 45,
      length_m: 1000,
      heading_deg: 45,
      start: [0, 0],
      end: [707.1, -707.1],
      thresholds: [{ ref: '23', x: 600, z: -600, station_m: 848.5 }],
      profile: { step_m: 500, heights_m: [40, 50, 60] },
    },
    deck: { ring: [[500, -400], [700, -600], [650, -650], [450, -450]], from_m: 700, to_m: 1000,
      thickness_m: 3 },
    pillars: { diameter_m: 3, items: [[550, -500, 5, 57]] },
    taxiways: [{ id: 'w1', width_m: 23, bridge: false, points: [[0, 50], [100, 50]] }],
    aprons: [{ id: 'w2', ring: [[0, 100], [50, 100], [50, 150]] }],
    terminals: [{ id: 'w3', name: 'T', ring: [[0, 200], [50, 200], [50, 250]], height_m: 12 }],
  };
}

describe('approach flight', () => {
  it('passes its marks in story order', () => {
    const m = flight.marks;
    const order = [
      m.seaTurnStartS,
      m.seaTurnEndS,
      m.coastPassS,
      m.finalStartS,
      m.deckEndS,
      m.thresholdS,
      m.touchdownS,
      m.stopS,
    ];
    for (let i = 1; i < order.length; i += 1) expect(order[i]).toBeGreaterThan(order[i - 1]);
    expect(flight.durationS).toBe(m.stopS);
  });

  it('crosses the threshold of runway 23 at about 15 m and lands on the runway', () => {
    const over = flight.poseAt(flight.marks.thresholdS);
    const { u } = runwayAxes(DEFAULT_RUNWAY);
    const surface = runwaySurface(DEFAULT_RUNWAY, DEFAULT_RUNWAY.threshold23M);
    expect(over.contact.y - surface).toBeGreaterThan(12);
    expect(over.contact.y - surface).toBeLessThan(18);
    const heading23 = (deg(Math.atan2(-u[0], u[1])) + 360) % 360;
    expect(Math.abs(deg(over.trackRad) - (heading23 - 360))).toBeLessThan(1);
    const down = flight.poseAt(flight.marks.touchdownS + 0.2);
    expect(down.onGround).toBe(true);
    const s =
      (down.contact.x - DEFAULT_RUNWAY.start[0]) * u[0] +
      (down.contact.z - DEFAULT_RUNWAY.start[1]) * u[1];
    expect(Math.abs(down.contact.y - runwaySurface(DEFAULT_RUNWAY, s))).toBeLessThan(0.05);
    expect(DEFAULT_RUNWAY.threshold23M - s).toBeGreaterThan(FLIGHT.touchdownAfterM - 30);
  });

  it('flies plausibly: speeds, bank, gear and pitch', () => {
    for (let t = 0; t < flight.durationS; t += 2) {
      const p = flight.poseAt(t);
      expect(p.speedMps).toBeGreaterThan(FLIGHT.taxiMps - 0.01);
      expect(p.speedMps).toBeLessThan(130);
      expect(Math.abs(deg(p.bankRad))).toBeLessThanOrEqual(30.01);
      expect(deg(p.pitchRad)).toBeGreaterThan(-4);
      expect(deg(p.pitchRad)).toBeLessThan(10);
      if (!p.onGround) expect(p.contact.y).toBeGreaterThan(60);
    }
    expect(flight.poseAt(flight.marks.seaTurnStartS).gear).toBe(0);
    expect(flight.poseAt(flight.marks.finalStartS).gear).toBe(1);
    const turning = flight.poseAt((flight.marks.seaTurnStartS + flight.marks.seaTurnEndS) / 2);
    expect(deg(turning.bankRad)).toBeLessThan(-10);
  });

  it('keeps the route shots in story order and climbs in shot 12', () => {
    const ids = ['s13', 's14', 's15', 's16', 's17', 's18', 's19'];
    const times = ids.map((id) => flight.pathTimeForShot(id, 0) ?? NaN);
    for (let i = 1; i < times.length; i += 1) expect(times[i]).toBeGreaterThan(times[i - 1]);
    expect(Object.keys(ROUTE_SHOTS)).toEqual(ids);
    expect(flight.pathTimeForShot('s05', 0)).toBeNull();
    const a = flight.poseForShot('s12', 0);
    const b = flight.poseForShot('s12', 7);
    expect(a && b && b.contact.y - a.contact.y).toBeCloseTo(CLIMB.climbMps * 7, 5);
    expect(a?.gear).toBe(0);
  });

  it('touches down within shot 18 and is over the deck end within shot 17', () => {
    const at18 = flight.pathTimeForShot('s18', 0) ?? NaN;
    expect(flight.marks.touchdownS - at18).toBeGreaterThan(0.5);
    expect(flight.marks.touchdownS - at18).toBeLessThan(3);
    const at17 = flight.pathTimeForShot('s17', 0) ?? NaN;
    expect(flight.marks.deckEndS - at17).toBeGreaterThan(3);
    expect(flight.marks.deckEndS - at17).toBeLessThan(7);
  });

  it('puts the window eye inside the cabin and looks sideways', () => {
    const pose = flight.poseAt(flight.marks.coastPassS);
    const left = flight.windowView(pose, 'left');
    const right = flight.windowView(pose, 'right');
    expect(left.position.distanceTo(pose.position)).toBeLessThan(10);
    const look = new Vector3(0, 0, -1).applyQuaternion(left.quaternion);
    const side = new Vector3(-1, 0, 0).applyQuaternion(pose.quaternion);
    expect(look.dot(side)).toBeGreaterThan(0.8);
    const lookRight = new Vector3(0, 0, -1).applyQuaternion(right.quaternion);
    expect(lookRight.dot(side)).toBeLessThan(-0.8);
  });

  it('shapes the glide path from 15 m at the threshold to the ground at touchdown', () => {
    expect(glideHeight(0)).toBeCloseTo(15, 6);
    expect(glideHeight(-FLIGHT.touchdownAfterM)).toBeCloseTo(0, 6);
    expect(glideHeight(1000)).toBeCloseTo(15 + 1000 * Math.tan((3 * Math.PI) / 180), 6);
    expect(glideHeight(-1)).toBeLessThan(15);
    expect(glideHeight(-1)).toBeGreaterThan(glideHeight(-200));
  });
});

describe('airport.json', () => {
  it('parses the bake output and maps between frames', () => {
    const data = parseAirport(airportDoc());
    expect(data.runway.profile).toEqual([40, 50, 60]);
    expect(data.pillars[0]).toEqual({ x: 550, z: -500, bottom: 5, top: 57 });
    const [bx, bz] = toBay(data.placement, 100, -200);
    expect(fromBay(data.placement, bx, bz)).toEqual([
      expect.closeTo(100, 6),
      expect.closeTo(-200, 6),
    ]);
    const [s, d] = runwayStation(data.runway, 353.55, -353.55);
    expect(s).toBeCloseTo(500, 0);
    expect(d).toBeCloseTo(0, 1);
    const frame = runwayFrameOf(data);
    expect(frame.threshold23M).toBe(848.5);
    expect(frame.deckEndM).toBeGreaterThan(frame.deckToM - 300);
  });

  it('rejects broken files', () => {
    const doc = airportDoc();
    delete (doc.runway as Record<string, unknown>).profile;
    expect(() => parseAirport(doc)).toThrow(AirportFormatError);
    expect(() => parseAirport({ ...airportDoc(), version: 2 })).toThrow(AirportFormatError);
  });

  it('cuts taxiway lines where they cross the runway strip', () => {
    const data: AirportData = parseAirport(airportDoc());
    const parts = offRunway(
      [
        [-100, -100],
        [300, -300],
        [500, 0],
      ],
      data.runway,
      25,
    );
    expect(parts.length).toBe(2);
    for (const part of parts) {
      for (const [x, z] of part) {
        const [s, d] = runwayStation(data.runway, x, z);
        expect(s < 0 || s > data.runway.lengthM || Math.abs(d) > 25).toBe(true);
      }
    }
  });

  it('matches the baked runway when public/world-airport exists', () => {
    const file = join(__dirname, '..', 'public', 'world-airport', 'airport.json');
    if (!existsSync(file)) return;
    const frame = runwayFrameOf(parseAirport(JSON.parse(readFileSync(file, 'utf-8'))));
    expect(frame.start[0]).toBeCloseTo(DEFAULT_RUNWAY.start[0], 0);
    expect(frame.end[1]).toBeCloseTo(DEFAULT_RUNWAY.end[1], 0);
    expect(frame.threshold23M).toBeCloseTo(DEFAULT_RUNWAY.threshold23M, 0);
    expect(frame.deckEndM).toBeCloseTo(DEFAULT_RUNWAY.deckEndM, 0);
    const length = Math.hypot(frame.end[0] - frame.start[0], frame.end[1] - frame.start[1]);
    for (let s = 0; s < length; s += 100) {
      expect(runwaySurface(frame, s)).toBeCloseTo(runwaySurface(DEFAULT_RUNWAY, s), 0);
    }
  });
});

describe('airliner', () => {
  const plane = createAirliner({ textures: false });

  it('has three detail levels, coarser further away', () => {
    const triangles = plane.triangles();
    expect(triangles.length).toBe(3);
    expect(triangles[0]).toBeGreaterThan(triangles[1]);
    expect(triangles[1]).toBeGreaterThan(triangles[2]);
    expect(triangles[0]).toBeLessThan(40000);
    expect(plane.object.levels.map((l) => l.distance)).toEqual([...AIRLINER.lodDistancesM]);
  });

  it('is about 36 m long with a 34 m span', () => {
    plane.object.updateMatrixWorld(true);
    const level = plane.object.levels[0].object;
    const box = { min: new Vector3(Infinity, Infinity, Infinity), max: new Vector3(-Infinity,
      -Infinity, -Infinity) };
    level.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      child.geometry.computeBoundingBox();
      const b = child.geometry.boundingBox?.clone().applyMatrix4(child.matrixWorld);
      if (!b) return;
      box.min.min(b.min);
      box.max.max(b.max);
    });
    expect(box.max.z - box.min.z).toBeGreaterThan(34);
    expect(box.max.z - box.min.z).toBeLessThan(39);
    expect(box.max.x - box.min.x).toBeGreaterThan(33);
    expect(box.max.x - box.min.x).toBeLessThan(36);
  });

  it('turns all six rim faces with the wheels and keeps the distant silhouette light', () => {
    plane.setWheelSpin(.74);
    const counts = plane.object.levels.map(level => {
      let count = 0;
      level.object.traverse(child => {
        if (child.name !== 'wheel-rim') return;
        expect(child.parent?.rotation.x).toBeCloseTo(.74);
        count++;
      });
      return count;
    });
    expect(counts).toEqual([6, 6, 0]);
    plane.setWheelSpin(0);
  });

  it('retracts the gear', () => {
    plane.setGear(0);
    const hidden: boolean[] = [];
    plane.object.levels[0].object.traverse((child) => {
      if (child.name.startsWith('gear-')) hidden.push(child.visible);
    });
    expect(hidden.length).toBe(3);
    expect(hidden.every((visible) => !visible)).toBe(true);
    plane.setGear(1);
  });

  it('has a closed airfoil and a fuselage that tapers at both ends', () => {
    const outline = airfoil(18, 0.12, 0.02);
    expect(Math.max(...outline.map((p) => p.y)) - Math.min(...outline.map((p) => p.y)))
      .toBeCloseTo(0.12, 1);
    expect(fuselageSection(0.5).rx).toBeCloseTo(AIRLINER.fuselageRadiusM, 6);
    expect(fuselageSection(0).rx).toBeLessThan(0.01);
    expect(fuselageSection(0.005).rx).toBeLessThan(AIRLINER.fuselageRadiusM * 0.5);
    expect(fuselageSection(1).rx).toBeLessThan(AIRLINER.fuselageRadiusM * 0.3);
  });

  it('mirrors geometry without turning faces inside out', () => {
    const plate = new PlaneGeometry(1, 1).translate(2, 0, 0);
    const mirrored = mirrorX(plate);
    expect(mirrored.getAttribute('position').getX(0)).toBeLessThan(0);
    expect(mirrored.getAttribute('normal').getZ(0)).toBeCloseTo(1, 6);
  });
});

describe('approach helpers', () => {
  it('writes upward polygons and ribbons', () => {
    const writer = new GeometryWriter();
    writer.polygon(
      [
        [0, 0],
        [10, 0],
        [10, 10],
      ],
      () => 1,
      1,
    );
    writer.ribbon(
      [
        [0, 0],
        [0, -20],
      ],
      4,
      () => 0,
      0.1,
      1,
      5,
    );
    const geometry = writer.build();
    expect(geometry).not.toBeNull();
    geometry?.computeVertexNormals();
    const normals = geometry?.getAttribute('normal');
    for (let i = 0; i < (normals?.count ?? 0); i += 1) {
      expect(normals?.getY(i)).toBeGreaterThan(0.99);
    }
    expect(densify([[0, 0], [0, 10]], 3).length).toBe(5);
  });

  it('places the cloud deck around its centre', () => {
    const centre = new Vector3(100, 0, -200);
    const puffs = placeDeckPuffs(centre, createRng('deck'), 50);
    expect(puffs.length).toBe(50 * 8);
    for (let i = 0; i < 50; i += 1) {
      expect(Math.abs(puffs[i * 8] - centre.x)).toBeLessThanOrEqual(CLOUD_DECK.spreadM / 2);
      expect(Math.abs(puffs[i * 8 + 1] - CLOUD_DECK.centreM)).toBeLessThan(50);
    }
  });

  it('clips the backdrop inside the patch and restores it', () => {
    const scene = new Scene();
    const backdrop = new Group();
    backdrop.name = 'backdrop';
    const island = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial());
    const clouds = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial());
    clouds.name = 'backdrop-clouds';
    backdrop.add(island, clouds);
    scene.add(backdrop);
    const renderer = { localClippingEnabled: false } as unknown as Parameters<
      typeof cutBackdrop
    >[1];
    const cut = cutBackdrop(scene, renderer, [100, -50, 300, 50], 0);
    const material = island.material as MeshBasicMaterial;
    expect(cut.materials).toBe(1);
    expect(material.clippingPlanes?.length).toBe(4);
    expect(material.clipIntersection).toBe(true);
    expect((clouds.material as MeshBasicMaterial).clippingPlanes).toBeNull();
    const inside = new Vector3(200, 0, 0);
    expect(material.clippingPlanes?.every((p) => p.distanceToPoint(inside) < 0)).toBe(true);
    const outside = new Vector3(50, 0, 0);
    expect(material.clippingPlanes?.some((p) => p.distanceToPoint(outside) > 0)).toBe(true);
    expect(renderer.localClippingEnabled).toBe(true);
    cut.restore();
    expect(material.clippingPlanes).toBeNull();
    expect(renderer.localClippingEnabled).toBe(false);
  });
});
