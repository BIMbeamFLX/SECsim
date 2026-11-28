import { describe, expect, it } from 'vitest';
import { SIX_HUNDRED_AVATARS, sixHundredPortrait } from '../src/npc/participantPortraits';
import { PLAYER_PORTRAIT_KEY, playerPortraitPreference } from '../src/ui/playerPortrait';

describe('the player’s phone portrait', () => {
  it('offers each original once and restores a valid choice after a new session', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); } };
    expect(new Set(SIX_HUNDRED_AVATARS).size).toBe(30);
    expect(SIX_HUNDRED_AVATARS.every(id => !!sixHundredPortrait(id))).toBe(true);
    storage.setItem(PLAYER_PORTRAIT_KEY, 'removed-artwork');
    const phone = playerPortraitPreference(storage);
    expect(phone.id).toBeNull();
    const chosen = SIX_HUNDRED_AVATARS[29];
    phone.choose(chosen); phone.choose('not-a-portrait');
    expect(playerPortraitPreference(storage).id).toBe(chosen);
  });

  it('keeps the selection during the session when storage is unavailable', () => {
    const phone = playerPortraitPreference(null);
    phone.choose(SIX_HUNDRED_AVATARS[2]);
    expect(phone.id).toBe(SIX_HUNDRED_AVATARS[2]);
  });
});
