import { describe, expect, it } from 'vitest';
import { COLLECTIBLES, collectible } from '../src/collectibles/data';
import {
  COLLECTION_KEY,
  createCollectionStore,
  parseCollection,
  readStored,
  type StorageLike,
  writeStored,
} from '../src/collectibles/store';
import { PINGPONG_REWARD } from '../src/minigames';

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const broken: StorageLike = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};

describe('collectibles', () => {
  it('link to official https pages without tracking or affiliate parameters', () => {
    const ids = new Set<string>();
    for (const item of COLLECTIBLES) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      const url = new URL(item.url);
      expect(url.protocol).toBe('https:');
      expect(url.search).toBe('');
      expect(url.hash).toBe('');
      expect(item.url).not.toMatch(/amazon|aliexpress|ref=|affiliate|utm_/i);
      // One everyday sentence, principle over protocol.
      const sentences = item.blurb.split(/[.!?](\s|$)/).filter((part) => part.trim().length > 1);
      expect(sentences).toHaveLength(1);
      expect(item.blurb).not.toMatch(/blockchain|crypto|NIP-?\d|LoRa|MHz/i);
    }
  });

  it('gives the Meshtastic radio for the first table tennis win', () => {
    const item = collectible(PINGPONG_REWARD);
    expect(item?.url).toBe('https://meshtastic.org');
    expect(collectible('nope')).toBeNull();
  });

  it('saves, reloads and ignores duplicates and unknown ids', () => {
    const storage = memoryStorage();
    const store = createCollectionStore(storage);
    expect(store.list()).toEqual([]);
    expect(store.add('meshtastic')).toBe(true);
    expect(store.add('meshtastic')).toBe(false);
    expect(store.add('shitcoin')).toBe(false);
    expect(JSON.parse(storage.data.get(COLLECTION_KEY) ?? '[]')).toEqual(['meshtastic']);
    expect(createCollectionStore(storage).has('meshtastic')).toBe(true);
  });

  it('survives broken, missing and corrupt storage', () => {
    const store = createCollectionStore(broken);
    expect(store.add('meshtastic')).toBe(true);
    expect(store.has('meshtastic')).toBe(true);
    expect(createCollectionStore(null).list()).toEqual([]);
    expect(readStored('x', broken)).toBeNull();
    expect(writeStored('x', '1', broken)).toBe(false);
    expect(parseCollection('{"a":1}')).toEqual([]);
    expect(parseCollection('[1,"meshtastic","meshtastic","x"]')).toEqual(['meshtastic']);
    expect(parseCollection('[')).toEqual([]);
  });
});
