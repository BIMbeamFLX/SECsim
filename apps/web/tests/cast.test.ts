import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESK_WORKERS } from '../src/cinematic/scenes/office';
import { CAST, CAST_DIR, type CastId, castMember, OFFICE_CAST } from '../src/npc/cast';
import { NPCS } from '../src/npc/data';
import { PASSERS } from '../src/npc/passersby';
import { findJoints, JOINT_KEYS } from '../src/player/avatar/joints';

/** The app's public folder: the asset base of a local checkout. */
const PUBLIC = 'public';
/** The cast files are pipeline output (tools/assets/own.json), absent in a bare clone. */
const INSTALLED = Object.values(CAST).every((m) => existsSync(join(PUBLIC, m.file)));
/** Upper bound of a cast file, bytes (packed: meshopt geometry, WebP atlas). */
const MAX_BYTES = 450_000;

interface GltfJson {
  nodes: { name?: string }[];
  skins: { joints: number[] }[];
  animations: { name: string }[];
  meshes: { primitives: { indices: number }[] }[];
  accessors: { count: number }[];
  extensionsUsed?: string[];
}

/** The JSON chunk of a GLB file. */
function glbJson(path: string): { json: GltfJson; bytes: number } {
  const data = readFileSync(path);
  const length = data.readUInt32LE(12);
  return { json: JSON.parse(data.subarray(20, 20 + length).toString('utf8')), bytes: data.length };
}

describe('cast register', () => {
  it('names each figure by its key, under the cast folder, at a human height', () => {
    for (const [key, member] of Object.entries(CAST)) {
      expect(member.id).toBe(key);
      if (key === 'pablo') {
        expect(member.file).toBe('models/story/pablo.glb');
        expect(NPCS.find((n) => n.id === key)?.model).toBe(member.file);
      } else {
        expect(member.file).toMatch(new RegExp(`^${CAST_DIR}[a-z-]+/${key}\\.glb$`));
      }
      expect(member.heightM).toBeGreaterThan(1.45);
      expect(member.heightM).toBeLessThan(2);
    }
    expect(castMember('pablo')).toBe(CAST.pablo);
    // The roster flatmates replace the invented Kai and Mira (Felix, 2026-11-22).
    expect(castMember('kai')).toBeNull();
    expect(castMember('mira')).toBeNull();
    expect(castMember('builder')).toBeNull();
    expect(castMember('__proto__')).toBeNull();
  });

  it('bundles the host outfit on the animated cowork figure', () => {
    const { json, bytes } = glbJson(join(PUBLIC, CAST.pablo.file));
    expect(json.skins).toHaveLength(2);
    expect(json.nodes.some((n) => n.name === "Pablo's host outfit")).toBe(true);
    expect(json.animations.map((a) => a.name).sort()).toEqual(['idle', 'run', 'sit', 'talk', 'walk']);
    expect(bytes).toBeLessThan(MAX_BYTES);
  });

  it('seats office workers only at the intro desks, each once', () => {
    expect(new Set(OFFICE_CAST).size).toBe(OFFICE_CAST.length);
    for (const id of OFFICE_CAST) expect(CAST[id].role).toBe('office');
    expect(DESK_WORKERS.high).toBeLessThanOrEqual(OFFICE_CAST.length);
    expect(DESK_WORKERS.low).toBeLessThanOrEqual(DESK_WORKERS.medium);
  });

  it('uses only cast files the register knows', () => {
    const files = new Set(Object.values(CAST).map((m) => m.file));
    for (const npc of NPCS.filter((n) => n.model.startsWith(CAST_DIR))) {
      expect(files.has(npc.model), npc.id).toBe(true);
    }
    for (const passer of PASSERS) expect(CAST[passer.cast]).toBeDefined();
  });
});

describe.skipIf(!INSTALLED)('cast files', () => {
  const ids = Object.keys(CAST) as CastId[];

  it.each(ids)('%s is packed, rigged on the 24 game joints and has all five clips', (id) => {
    const { json, bytes } = glbJson(join(PUBLIC, CAST[id].file));
    expect(bytes).toBeLessThan(MAX_BYTES);
    expect(json.extensionsUsed).toContain('EXT_meshopt_compression');
    const joints = json.skins[0].joints.map((j) => json.nodes[j].name ?? '');
    expect(joints).toHaveLength(24);
    const found = findJoints(joints);
    for (const key of JOINT_KEYS) expect(found[key], key).toBeDefined();
    expect(found.spine).toBe('Spine02');
    const clips = json.animations.map((a) => a.name).sort();
    expect(clips).toEqual(['idle', 'run', 'sit', 'talk', 'walk']);
    const triangles = json.meshes
      .flatMap((m) => m.primitives)
      .reduce((sum, p) => sum + json.accessors[p.indices].count / 3, 0);
    expect(triangles).toBeGreaterThan(5000);
    expect(triangles).toBeLessThan(20000);
  });
});
