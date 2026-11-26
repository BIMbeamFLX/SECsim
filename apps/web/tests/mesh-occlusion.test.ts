import { describe, expect, it } from 'vitest';
import { castRay, indexBuildings, SHADOW_LOSS, type BuildingShape } from '../src/world/mesh/occlusion';
import {
  applyCheat,
  describe as describeSettings,
  friendlySettings,
  honestSettings,
  isHonest,
  optimism,
  radioFor,
} from '../src/world/mesh/realism';
import { classifyLink, linkMarginDb, MESH_RADIO } from '../src/world/mesh/relay-boats';

/**
 * Radio shadowing by ray casting, and the optimism knobs that can be switched off.
 *
 * The tests are the specification: a clear ray costs nothing, a ridge costs a lot, a building on
 * the path costs something, and the cheat code `honest` really does remove every decibel of
 * generosity the game ships with.
 */

const flat = (): number => 0;
const ridge = (x: number): number => (x > 400 && x < 700 ? 200 : 0);
const block = (x: number, z: number): BuildingShape => ({
  ring: [
    [x - 20, z - 20],
    [x + 20, z - 20],
    [x + 20, z + 20],
    [x - 20, z + 20],
  ],
  heightM: 40,
});

describe('ray casting', () => {
  const a = { x: 0, z: 0, heightM: 30 };
  const b = { x: 1000, z: 0, heightM: 30 };

  it('costs nothing over flat water with no buildings', () => {
    const hit = castRay(a, b, { terrain: flat });
    expect(hit.clear).toBe(true);
    expect(hit.lossDb).toBe(0);
    expect(hit.fresnelRatio).toBeGreaterThan(1);
  });

  it('charges an obstruction when a ridge cuts the line, and says where', () => {
    const hit = castRay(a, b, { terrain: ridge });
    expect(hit.clear).toBe(false);
    expect(hit.blockedBy).toBe('terrain');
    expect(hit.lossDb).toBeGreaterThanOrEqual(SHADOW_LOSS.obstructionDb);
    expect(hit.worstAt).toBeGreaterThan(0.4);
    expect(hit.worstAt).toBeLessThan(0.7);
  });

  it('charges more the deeper the ridge reaches past the line', () => {
    const shallow = castRay(a, b, { terrain: (x) => (x > 400 && x < 700 ? 40 : 0) });
    const deep = castRay(a, b, { terrain: (x) => (x > 400 && x < 700 ? 120 : 0) });
    expect(deep.lossDb).toBeGreaterThan(shallow.lossDb);
  });

  it('finds a building on the path that reaches above the line', () => {
    const hit = castRay(a, b, { terrain: flat, buildings: [block(500, 0)] });
    expect(hit.clear).toBe(false);
    expect(hit.blockedBy).toBe('building');
    expect(hit.blockedHeightM).toBe(40);
    // A building costs the obstruction plus a graze charge; a roof is not a bare ridge.
    expect(hit.lossDb).toBeGreaterThan(SHADOW_LOSS.obstructionDb);
  });

  it('ignores a building that stays under the line', () => {
    const low: BuildingShape = { ...block(500, 0), heightM: 10 };
    const hit = castRay(a, b, { terrain: flat, buildings: [low] });
    expect(hit.clear).toBe(true);
    expect(hit.lossDb).toBe(0);
  });

  it('ignores a building beside the path', () => {
    const hit = castRay(a, b, { terrain: flat, buildings: [block(500, 400)] });
    expect(hit.clear).toBe(true);
  });

  it('buckets buildings so a ray does not look at all of them', () => {
    const bucket = indexBuildings([block(0, 0), block(500, 0), block(5000, 5000)], 48);
    expect(bucket.map.size).toBeGreaterThan(1);
    expect(bucket.cellM).toBe(48);
  });

  it('is symmetric: the same ray reversed finds the same obstacle', () => {
    const forward = castRay(a, b, { terrain: ridge });
    const back = castRay(b, a, { terrain: ridge });
    expect(back.lossDb).toBeCloseTo(forward.lossDb, 6);
    expect(back.worstAt).toBeCloseTo(1 - forward.worstAt, 6);
  });
});

describe('the optimism knobs', () => {
  it('ships friendlier than honest, and says so', () => {
    const honest = honestSettings();
    const friendly = friendlySettings();
    expect(isHonest(honest)).toBe(true);
    expect(isHonest(friendly)).toBe(false);
    expect(optimism(honest)).toBe(0);
    expect(optimism(friendly)).toBeGreaterThan(0);
  });

  it('buys range with the friendly settings and gives it back with the cheat', () => {
    // Measured with the sheet's own numbers: 8 km at 868 MHz costs 109.3 dB of free space, a ridge
    // plus a roof across it costs 59 dB, so the honest margin is -0.8 dB -- lost. The six friendly
    // decibels make it +5.2 dB -- works. That is the whole knob in one line, and it is computed,
    // not asserted.
    const geometry = { distanceM: 8000, obstructionDb: 55, fresnelDb: 4 };
    const honestMargin = linkMarginDb(radioFor(honestSettings()), geometry);
    const friendlyMargin = linkMarginDb(radioFor(friendlySettings()), geometry);
    expect(honestMargin).toBeLessThan(0);
    expect(friendlyMargin).toBeGreaterThanOrEqual(3);
    expect(friendlyMargin - honestMargin).toBeCloseTo(6, 6);
    expect(classifyLink(honestMargin)).toBe('lost');
    expect(classifyLink(friendlyMargin)).toBe('works');
    // And the cheat restores the verdict the bench would give.
    const back = applyCheat('honest');
    expect(back).toBeDefined();
    expect(
      classifyLink(linkMarginDb(radioFor(back as Record<string, number>), geometry)),
    ).toBe('lost');
  });

  it('applies the cheat codes it documents, and refuses the others', () => {
    expect(applyCheat('honest')).toEqual(honestSettings());
    expect(applyCheat('HONEST')).toEqual(honestSettings());
    expect(applyCheat('friendly')).toEqual(friendlySettings());
    const middle = applyCheat('honest links');
    expect(middle).toBeDefined();
    expect(middle?.linkMarginDb).toBe(0);
    expect(middle?.obstructionScale).toBe(1);
    // The friendly wind survives, because that one is a game concession, not a measurement.
    expect(middle?.windKindness).toBe(friendlySettings().windKindness);
    expect(applyCheat('idkfa')).toBeUndefined();
  });

  it('describes every knob in one line, tagged honest or friendly', () => {
    const lines = describeSettings(honestSettings());
    expect(lines).toHaveLength(7);
    for (const line of lines) expect(line).toContain('honest');
    expect(describeSettings(honestSettings())[0]).toContain('linkMarginDb');
  });

  it('keeps the honest radio identical to the sheet the bench uses', () => {
    const honest = radioFor(honestSettings());
    expect(honest.sensitivityDbm).toBe(MESH_RADIO.sensitivityDbm);
    expect(honest.boatMastM).toBe(MESH_RADIO.boatMastM);
  });
});
