import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../src/collectibles/store';
import { NPCS } from '../src/npc/data';
import { createFlx, FLX_MUTED_KEY, FLX_SAVE_KEY, flxMutedBySearch } from '../src/npc/flx';
import { FLX, FLX_COHORT, FLX_PLAYER } from '../src/npc/flx.data';
import { createRng } from '../src/util/random';
import { RELEASES_MD, releasedLines } from './releases';

/** Pablo's replies to FLX600, word for word as he released them (fixtures/pablo-release.txt). */
const PABLO_REPLIES = releasedLines(RELEASES_MD, 'YOUR REPLIES TO FLX600');

function memoryStorage(seed: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = { ...seed };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

/** A voice past the quiet start, with a fresh store. */
function voice(options: Parameters<typeof createFlx>[0] = {}) {
  const flx = createFlx({ storage: memoryStorage(), rng: createRng('test'), ...options });
  flx.update(FLX.timing.quietStartS);
  return flx;
}

/** Fire a moment until chance lets it through; advances the clock past the cooldown each try. */
function fireSoon(flx: ReturnType<typeof createFlx>, id: Parameters<ReturnType<typeof createFlx>['moment']>[0]) {
  for (let i = 0; i < 50; i += 1) {
    const shot = flx.moment(id, { channel: 'feed' });
    if (shot) return shot;
  }
  return null;
}

const ALL = [...FLX.quips];
const text = (quip: (typeof ALL)[number]): string =>
  `${quip.line} ${quip.reaction?.text ?? ''}`;

describe('FLX600 data', () => {
  it('has 35 quips, at least 10 per angle, unique ids', () => {
    expect(ALL).toHaveLength(35);
    expect(new Set(ALL.map((q) => q.id)).size).toBe(35);
    for (const angle of ['timing', 'tyrol', 'tech'] as const) {
      expect(ALL.filter((q) => q.angle === angle).length, angle).toBeGreaterThanOrEqual(10);
    }
  });

  it('swears in the lines that fire today, not only in later ones', () => {
    const crude = /\b(fuck\w*|shit|shat|arse|bastards?)\b/i;
    const now = ALL.filter((q) => q.when === 'now' && crude.test(q.line));
    expect(now.length).toBeGreaterThanOrEqual(6);
  });

  it('gives Gigi no fallback line and no denial (his release; the airport premise is gone)', () => {
    const denial = /never seen this man|don't know him|not together/i;
    for (const quip of ALL) {
      expect(denial.test(quip.reaction?.text ?? ''), quip.id).toBe(false);
    }
    expect(FLX.reactions.filter((item) => denial.test(item.text))).toEqual([]);
    expect(FLX.reactions.map((item) => item.by)).not.toContain('Gigi');
  });

  it('never makes Pablo the joke; he answers only with his released lines', () => {
    // His six replies to FLX600 as the list he released has them (Pablo, 2026-12-10).
    expect(PABLO_REPLIES).toHaveLength(6);
    const his: string[] = [];
    for (const quip of ALL) {
      expect(/pablo/i.test(text(quip)), quip.id).toBe(false);
      if (quip.reaction?.by !== 'Pablo') continue;
      expect(PABLO_REPLIES, quip.id).toContain(quip.reaction.text);
      his.push(quip.reaction.text);
    }
    expect(his.sort()).toEqual([...PABLO_REPLIES].sort());
    for (const item of FLX.reactions) expect(item.by, item.text).not.toBe('Pablo');
  });

  it('gives the courtyard lines answers from who stands there', () => {
    const me = NPCS.find((npc) => npc.id === 'flx600');
    for (const quip of ALL.filter((q) => q.moment === 'talk')) {
      const by = NPCS.find((npc) => npc.name === quip.reaction?.by);
      expect(by?.placeNr, quip.id).toBe(me?.placeNr);
      const d = Math.hypot((by?.offsetX ?? 99) - (me?.offsetX ?? 0), (by?.offsetZ ?? 99) - (me?.offsetZ ?? 0));
      expect(d, quip.id).toBeLessThanOrEqual(FLX.timing.presentM);
    }
  });

  it('keeps every line and reaction within 100 characters', () => {
    for (const quip of ALL) {
      expect(quip.line.length, quip.id).toBeLessThanOrEqual(100);
      expect(quip.line.trim(), quip.id).not.toBe('');
      if (quip.reaction) expect(quip.reaction.text.length, quip.id).toBeLessThanOrEqual(100);
    }
    for (const item of FLX.reactions) expect(item.text.length).toBeLessThanOrEqual(100);
    for (const line of Object.values(FLX.mute)) expect(line.length).toBeLessThanOrEqual(100);
    // His radio lines: the filled line with the track also reads within the off air
    // (radio.test.ts).
    for (const item of FLX.radio) expect(item.text.length, item.text).toBeLessThanOrEqual(100);
  });

  it('follows the house terms', () => {
    for (const quip of ALL) {
      expect(/blockchain|crypto|NIP-?\d|BOLT ?\d|\[/i.test(text(quip)), quip.id).toBe(false);
    }
    for (const item of FLX.radio) {
      expect(/blockchain|crypto|NIP-?\d|BOLT ?\d|\[/i.test(item.text), item.text).toBe(false);
    }
  });

  it('keeps the week 6 finale secret', () => {
    const secrets = /submarine|\brudi\b|ransom|balloon|china|chinese|parcel|firmware|key from/i;
    for (const quip of ALL) expect(secrets.test(text(quip)), quip.id).toBe(false);
    for (const item of FLX.reactions) expect(secrets.test(item.text)).toBe(false);
    for (const item of FLX.radio) expect(secrets.test(item.text), item.text).toBe(false);
    // Spoiler quips stay out of the client bundle until their system exists.
    expect(ALL.some((q) => 'spoiler' in q && q.spoiler)).toBe(false);
  });

  it('punches at what people do, not who they are (deny-list screen)', () => {
    // Identity and slur screen; the list lives here, never in game data.
    const deny = new RegExp(
      [
        'jew', 'muslim', 'christian', 'catholic', 'priest', 'church', 'god\\b', 'allah', 'islam',
        'gay', 'lesbian', 'trans\\b', 'queer', 'homo', 'woman', 'women', 'girl', 'female',
        'black people', 'white people', 'race\\b', 'racial', 'ethnic', 'skin', 'asian',
        'african', 'arab', 'gypsy', 'roma\\b', 'retard', 'autis', 'cripple', 'spastic',
        'disabled', 'midget', 'nigg', 'fag', 'tranny', 'kill', 'shoot', 'stab', 'punch',
        'gun\\b', 'blood', 'sex', 'porn', 'naked', 'italians are', 'germans are', 'romans',
      ]
        .map((word) => String.raw`\b` + word)
        .join('|'),
      'i',
    );
    // The screen itself works: it catches a planted word and spares look-alikes.
    expect(deny.test('they kill the vibe')).toBe(true);
    expect(deny.test('a skill and a stack trace')).toBe(false);
    for (const quip of ALL) expect(deny.test(text(quip)), `${quip.id}: ${text(quip)}`).toBe(false);
    for (const item of FLX.reactions) expect(deny.test(item.text), item.text).toBe(false);
    for (const item of FLX.radio) expect(deny.test(item.text), item.text).toBe(false);
  });

  it('names only known reactors, and every Gigi reaction waits for his release', () => {
    const known = new Set([
      ...NPCS.map((npc) => npc.name),
      'LGTM',
      'Jin',
      'Avó Lurdes',
      FLX_PLAYER,
    ]);
    for (const quip of ALL) {
      if (!quip.reaction) continue;
      expect(known.has(quip.reaction.by), `${quip.id}: ${quip.reaction.by}`).toBe(true);
      if (quip.reaction.by === 'Gigi') {
        expect('needsRelease' in quip && quip.needsRelease, quip.id).toBe('gigi');
      }
    }
    for (const item of FLX.reactions) {
      expect(item.by === 'near' || known.has(item.by), item.by).toBe(true);
    }
  });

  it('stands in the cowork with his five courtyard lines', () => {
    const flx = NPCS.find((npc) => npc.id === 'flx600');
    expect(flx?.placeNr).toBe(2);
    expect(flx?.model).toBe('assets/models/roster/flx600.glb');
    expect(flx?.lines).toEqual(ALL.filter((q) => q.moment === 'talk').map((q) => q.line));
    expect(flx?.lines).toHaveLength(5);
  });
});

describe('FLX600 timing', () => {
  it('stays quiet in the first minute', () => {
    const flx = createFlx({ storage: memoryStorage(), rng: createRng('a') });
    for (let i = 0; i < 20; i += 1) expect(flx.moment('tt-loss')).toBeNull();
    flx.update(FLX.timing.quietStartS);
    expect(fireSoon(flx, 'tt-loss')?.id).toBe('tt-loss');
  });

  it('fires each line once per save, and the save survives a reload', () => {
    const storage = memoryStorage();
    const flx = createFlx({ storage, rng: createRng('b') });
    flx.update(60);
    expect(fireSoon(flx, 'tt-loss')?.id).toBe('tt-loss');
    flx.update(1000);
    for (let i = 0; i < 30; i += 1) expect(flx.moment('tt-loss')).toBeNull();
    expect(JSON.parse(storage.data[FLX_SAVE_KEY]).fired).toContain('tt-loss');
    const again = createFlx({ storage, rng: createRng('c') });
    again.update(1000);
    for (let i = 0; i < 30; i += 1) expect(again.moment('tt-loss')).toBeNull();
  });

  it('holds the cooldown: blocked at 89 s, allowed at 90 s', () => {
    const flx = voice();
    flx.debug.eager(true);
    expect(flx.moment('tt-loss')).not.toBeNull();
    flx.debug.eager(false);
    // Chance 1 for this check: a seed where the next draw passes is not needed, retry instead.
    flx.update(FLX.timing.cooldownS - 1);
    for (let i = 0; i < 30; i += 1) expect(flx.moment('tt-win')).toBeNull();
    flx.update(1);
    expect(fireSoon(flx, 'tt-win')?.id).toBe('tt-win');
  });

  it('caps unprompted quips at 4 per 10 minutes', () => {
    const flx = voice();
    const ids = [
      'tt-loss',
      'tt-win',
      'mesh-first-msg',
      'mesh-why-height',
      'mesh-long-link',
    ] as const;
    let fired = 0;
    for (const id of ids) {
      const shot = fireSoon(flx, id);
      if (shot) fired += 1;
      flx.update(FLX.timing.cooldownS);
    }
    // Five tries at 90 s apart fall inside 600 s: the fifth is capped.
    expect(fired).toBe(4);
    flx.update(600);
    expect(fireSoon(flx, 'mesh-long-link')?.id).toBe('m-gossip');
  });

  it('rolls the chance with a seeded generator: same seed, same answers', () => {
    const run = (): boolean[] => {
      const flx = voice({ rng: createRng('same') });
      const out: boolean[] = [];
      for (let i = 0; i < 6; i += 1) {
        out.push(flx.moment('tt-loss') !== null);
        flx.debug.reset();
      }
      return out;
    };
    const first = run();
    expect(run()).toEqual(first);
    expect(first.some(Boolean)).toBe(true);
    expect(first.every(Boolean)).toBe(false);
  });

  it('says nothing while a story beat or the menu owns the screen', () => {
    let free = false;
    const flx = voice({ canSpeak: () => free });
    flx.debug.eager(true);
    expect(flx.moment('tt-loss')).toBeNull();
    free = true;
    expect(flx.moment('tt-loss')?.id).toBe('tt-loss');
  });

  it('lets one quip through per event burst, also when eager', () => {
    const flx = voice();
    flx.debug.eager(true);
    expect(flx.moment('mesh-first-msg', { channel: 'feed' })?.id).toBe('m-first-msg');
    expect(flx.moment('mesh-long-link', { channel: 'feed' })).toBeNull();
    flx.update(0.1);
    expect(flx.moment('mesh-long-link', { channel: 'feed' })?.id).toBe('m-gossip');
  });

  it('runs timers on the game clock', () => {
    const flx = voice();
    const log: string[] = [];
    flx.later(1.2, () => log.push('b'));
    flx.later(0.8, () => log.push('a'));
    flx.update(0.5);
    expect(log).toEqual([]);
    flx.update(0.4);
    expect(log).toEqual(['a']);
    flx.update(0.4);
    expect(log).toEqual(['a', 'b']);
  });

  it('holds a waiting line while a story beat or the menu owns the screen', () => {
    // The welcome match: his after-match line waits out Pablo's beat instead of covering it.
    let free = true;
    const flx = voice({ canSpeak: () => free });
    const log: string[] = [];
    flx.later(FLX.timing.delayS, () => log.push('line'));
    free = false;
    flx.update(30);
    expect(log, 'a 30 s beat: still waiting').toEqual([]);
    expect(flx.debug.state().clockS, 'cooldowns still count').toBe(FLX.timing.quietStartS + 30);
    free = true;
    flx.update(FLX.timing.delayS / 2);
    expect(log, 'the delay starts after the beat').toEqual([]);
    flx.update(FLX.timing.delayS);
    expect(log).toEqual(['line']);
  });
});

describe('FLX600 reactions', () => {
  it('keeps the named reactor when present in the channel', () => {
    const flx = voice();
    flx.debug.eager(true);
    expect(flx.moment('tt-loss', { near: ['Pablo', 'Gigi'] })?.reaction).toEqual({
      by: 'Pablo',
      text: 'Mandatory means you come back tomorrow.',
    });
    flx.update(1);
    expect(flx.moment('mesh-perch-lurdes', { channel: 'feed' })?.reaction?.by).toBe('Avó Lurdes');
  });

  it('lets the player answer even when nobody stands near', () => {
    const flx = voice();
    flx.debug.eager(true);
    expect(flx.moment('walk-flipflops', { near: [] })?.reaction?.by).toBe(FLX_PLAYER);
  });

  it('falls back when the reactor is absent, never the same fallback twice in a row', () => {
    const flx = voice();
    flx.debug.eager(true);
    // Jin is at the cowork for the lock-in, and can deliver the written reaction.
    const shot = flx.moment('lockin-ledger', { channel: 'lockin' });
    expect(shot?.reaction?.by).toBe('Jin');
    // Gigi and Pablo are away: their answers fall back to whoever stands near, round after round.
    const said: string[] = [];
    const dialog = flx.dialog(
      (s) => {
        const own = ALL.find((q) => q.id === s.id)?.reaction;
        if (s.reaction && s.reaction.text !== own?.text) {
          said.push(`${s.reaction.by}: ${s.reaction.text}`);
        }
      },
      () => ['BitBlitBoi', 'Franchovy', 'BrainOrb'],
    );
    for (let i = 0; i < 18; i += 1) dialog.next();
    expect(said.length).toBeGreaterThanOrEqual(3);
    for (const line of said) expect(/^(Gigi|Pablo):/.test(line), line).toBe(false);
    for (let i = 1; i < said.length; i += 1) expect(said[i]).not.toBe(said[i - 1]);
  });

  it('withholds draft reactions even when Gigi stands nearest or is in the feed', () => {
    const flx = voice({ rng: createRng('gigi-near') });
    const said: string[] = [];
    const dialog = flx.dialog(
      (s) => {
        if (s.reaction?.by === 'Gigi') said.push(s.reaction.text);
      },
      () => ['Gigi', 'Pablo'],
    );
    for (let i = 0; i < 18; i += 1) dialog.next();
    expect(ALL.find((q) => q.id === 'c-border')?.reaction?.by).toBe('Gigi');
    expect(said).toEqual([]);
    flx.debug.eager(true);
    for (const q of ALL) {
      if (q.reaction?.by !== 'Gigi' || q.moment === 'talk') continue;
      flx.update(1);
      const shot = flx.moment(q.moment, { channel: 'feed' });
      expect(shot?.id).toBe(q.id);
      expect(shot?.reaction?.by).not.toBe('Gigi');
      expect(shot?.reaction?.text).not.toBe(q.reaction.text);
    }
  });

  it('after a match away from his table, "FLX, no." comes once from Jin, then nobody', () => {
    // Pablo more than 20 m away: Gigi stands nearest to FLX600 in the courtyard (5.6 m), Jin
    // next (8.3 m). Pablo's answer falls back; the second match finds no other fallback there.
    const flx = voice();
    flx.debug.eager(true);
    const said: (string | null)[] = [];
    for (const id of ['tt-win', 'tt-loss'] as const) {
      flx.update(1);
      const s = flx.moment(id, { near: ['Gigi', 'Jin'] });
      expect(s?.id).toBe(id);
      said.push(s?.reaction ? `${s.reaction.by}: ${s.reaction.text}` : null);
    }
    expect(said).toEqual(['Jin: FLX, no.', null]);
  });

  it('never gives "FLX, no." to Gigi or Pablo: the nearest other figure says it, or nobody', () => {
    // Pablo more than 20 m away: Gigi stands nearest (5.6 m), Jin next (8.3 m). A fallback's
    // words are invented: they go to Jin, and with Gigi alone near to nobody. Gigi has no
    // fallback of his own.
    const no = FLX.reactions.find((item) => item.id === 'no')?.text;
    const answers = (near: readonly string[]) =>
      Array.from({ length: 24 }, (_, i) => {
        const flx = voice({ rng: createRng(`near-${i}`) });
        flx.debug.eager(true);
        return flx.moment('tt-loss', { near })?.reaction ?? null;
      });
    const withJin = answers(['Gigi', 'Jin']);
    expect(withJin.filter((reaction) => reaction?.text === no).length).toBeGreaterThan(0);
    for (const reaction of withJin) {
      if (reaction && reaction.text === no) expect(reaction.by).toBe('Jin');
    }
    for (const reaction of answers(['Gigi'])) expect(reaction).toBeNull();
    // At his table Pablo stands nearest (3.2 m) and says only his released replies. Where
    // Gigi's answer to the border lecture is missing, "FLX, no." goes past Pablo to Jin.
    const fallbacks = (near: readonly string[]) => {
      const out: string[] = [];
      const dialog = voice({ rng: createRng('pablo-near') }).dialog(
        (s) => {
          const own = ALL.find((q) => q.id === s.id)?.reaction;
          if (s.reaction && s.reaction.text !== own?.text) {
            out.push(`${s.reaction.by}: ${s.reaction.text}`);
          }
        },
        () => near,
      );
      for (let i = 0; i < 5; i += 1) dialog.next();
      return out;
    };
    expect(fallbacks(['Pablo', 'Jin'])).toEqual([`Jin: ${no}`]);
    expect(fallbacks(['Pablo'])).toEqual([]);
  });

  it('names the cohort for a "FLX, no." in the feed', () => {
    const flx = voice({ rng: createRng('cohort') });
    flx.debug.eager(true);
    const seen = new Set<string>();
    for (let round = 0; round < 20; round += 1) {
      flx.debug.reset();
      const s = flx.moment('lockin-ledger', { channel: 'feed' });
      if (s?.reaction?.text === 'FLX, no.') seen.add(s.reaction.by);
    }
    for (const by of seen) expect(by).toBe(FLX_COHORT);
  });
});

describe('FLX600 talk and mute', () => {
  it('cycles the courtyard lines and hands each to the reaction channel', () => {
    const flx = voice();
    const shots: string[] = [];
    const dialog = flx.dialog((shot) => shots.push(shot.id), () => ['Pablo']);
    const talk = ALL.filter((q) => q.moment === 'talk');
    for (const quip of talk) expect(dialog.next()).toBe(quip.line);
    expect(dialog.next()).toBeNull();
    expect(dialog.next()).toBe(talk[0].line);
    expect(shots.slice(0, 5)).toEqual(talk.map((q) => q.id));
  });

  it('mutes: no unprompted quips, one talk line then silence, stored', () => {
    const storage = memoryStorage();
    const flx = createFlx({ storage, rng: createRng('m') });
    flx.update(600);
    flx.debug.eager(true);
    flx.setMuted(true);
    expect(storage.data[FLX_MUTED_KEY]).toBe('1');
    for (const quip of ALL) {
      if (quip.moment !== 'talk') expect(flx.moment(quip.moment), quip.id).toBeNull();
    }
    const dialog = flx.dialog(() => undefined);
    expect(dialog.next()).toBe(FLX.mute.off);
    expect(dialog.next()).toBeNull();
    // Muted after a reload too.
    expect(createFlx({ storage }).muted).toBe(true);
  });

  it('comes back with the minutes he was muted', () => {
    const storage = memoryStorage();
    let now = 1_000_000;
    const flx = createFlx({ storage, rng: createRng('back'), wallMs: () => now });
    flx.setMuted(true);
    now += 7 * 60_000;
    flx.setMuted(false);
    const dialog = flx.dialog(() => undefined);
    expect(dialog.next()).toBe('I was muted for 7 minutes. I wrote 40 new ones.');
    dialog.reset();
    expect(dialog.next()).toBe(ALL[0].line);
  });

  it('?flx=0 mutes for the session without touching the stored switch', () => {
    expect(flxMutedBySearch('?flx=0')).toBe(true);
    expect(flxMutedBySearch('?flx=1')).toBe(false);
    const storage = memoryStorage();
    const flx = createFlx({ storage, search: '?flx=0' });
    expect(flx.muted).toBe(true);
    flx.setMuted(false);
    expect(storage.data[FLX_MUTED_KEY]).toBeUndefined();
  });
});
