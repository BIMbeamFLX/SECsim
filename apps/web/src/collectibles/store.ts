/**
 * Saved collection and other small per-browser values. Every storage access is wrapped:
 * private windows and blocked site data make localStorage throw or forget, and the game
 * then simply starts with an empty collection.
 */
import { COLLECTIBLES } from './data';

/** The part of Storage the game uses. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Storage key of the collection. */
export const COLLECTION_KEY = 'secsim.collectibles.v1';

/** window.localStorage, or null where it is missing or blocked. */
export function safeStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Read a value; null if missing or unreadable. */
export function readStored(key: string, storage = safeStorage()): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Write a value; false if the browser refused. */
export function writeStored(key: string, value: string, storage = safeStorage()): boolean {
  try {
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Known collectible ids from a stored JSON text; unknown ids and junk are dropped. */
export function parseCollection(text: string | null): string[] {
  if (!text) return [];
  try {
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value)) return [];
    const known = new Set(COLLECTIBLES.map((item) => item.id));
    const ids = value.filter((id): id is string => typeof id === 'string' && known.has(id));
    return [...new Set(ids)];
  } catch {
    return [];
  }
}

/** The player's collection. */
export interface CollectionStore {
  has(id: string): boolean;
  /** Add an item; true if it is new. Saving may fail silently, the item is kept for the session. */
  add(id: string): boolean;
  /** Owned ids in the order they were found. */
  list(): string[];
}

/** Load the collection from storage (default localStorage). */
export function createCollectionStore(
  storage: StorageLike | null = safeStorage(),
): CollectionStore {
  const owned = parseCollection(readStored(COLLECTION_KEY, storage));
  return {
    has: (id) => owned.includes(id),
    add(id: string): boolean {
      if (owned.includes(id) || !COLLECTIBLES.some((item) => item.id === id)) return false;
      owned.push(id);
      writeStored(COLLECTION_KEY, JSON.stringify(owned), storage);
      return true;
    },
    list: () => [...owned],
  };
}
