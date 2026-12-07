import { describe, expect, it } from 'vitest';
import { NPCS } from '../src/npc/data';
import { participantPortrait, SIX_HUNDRED_AVATARS, sixHundredPortrait } from '../src/npc/participantPortraits';
import cast from '../../../design/assets/cast/characters.json';

describe('participant avatars', () => {
  it('offers exactly the 600 full-body identities in the art register', () => {
    const ids = cast.filter(member => member.kind === '600-fullbody').map(member => member.id).sort();
    expect(SIX_HUNDRED_AVATARS).toEqual(ids);
    expect(new Set(ids.map(sixHundredPortrait)).size).toBe(ids.length);
    expect(sixHundredPortrait('unknown')).toBeUndefined();
  });

  it('resolves the active cast and preserves FLX’s registered 600 identity', () => {
    expect(participantPortrait('flx600')).toBe(sixHundredPortrait('flx'));
    for (const id of [...NPCS.map(member => member.id), 'mapsky', 'qiao-lan', 'farmer',
      'handpacker', 'honeybadger', 'saltmonster']) {
      expect(participantPortrait(id), id).toBeTruthy();
    }
    expect(participantPortrait('salt-monster')).toBe(participantPortrait('saltmonster'));
    expect(participantPortrait('unknown')).toBeUndefined();
  });
});
