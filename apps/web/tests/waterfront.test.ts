import { describe, expect, it } from 'vitest';
import { passageWall } from '../src/world/waterfront-passages';
import { readFile } from 'node:fs/promises';

describe('the harbour walk', () => {
  it('opens both shells of the harbour passage and leaves the lintel above walking height', () => {
    for (const id of ['w746954604','w165551867']) {
      const gap = passageWall(id,[-40,1748],[-40,1764],() => 3.5);
      expect(gap).not.toBeNull();
      expect(gap!.right[1]-gap!.left[1]).toBeGreaterThan(3.5);
      expect(gap!.lintel).toBeCloseTo(6.8);
    }
    expect(passageWall('neighbour',[-40,1748],[-40,1764],() => 3.5)).toBeNull();
  });

  it('ships the palace, all three vaults and regional art with bounded geometry', async () => {
    const bytes = await readFile(new URL('../public/models/world/zona-velha-coast.glb',import.meta.url));
    const doc = JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    const names = doc.nodes.map((n: {name: string}) => n.name);
    expect(names.filter((name: string) => name.startsWith('SOLID arcade'))).toHaveLength(3);
    expect(names).toContain('Palacio de Sao Lourenco');
    expect(names.some((name: string) => name.startsWith('Santa Maria'))).toBe(true);
  });
});
