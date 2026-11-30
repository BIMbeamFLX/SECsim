/**
 * The two looks of the intro (Felix 2026-11-26): the grey office is a light comic, the bridge
 * shot drains it away, and everything after is real 3D in the game look with its words in the
 * subtitle box.
 */
import { describe, expect, it } from 'vitest';
import {
  COMIC_STYLE,
  type ComicStyle,
  comicColour,
  DRAIN_EDGE,
  DRAIN_RIM,
  DRAIN_WOBBLE,
  drainMask,
  HEAVY_STYLE,
  PALETTES,
} from '../src/cinematic/engine/comic';
import { createCore } from '../src/cinematic/engine/core';
import { leavingTransition } from '../src/cinematic/engine/director';
import {
  layoutPanels,
  layoutReal,
  lerpRect,
  pageArea,
  subtitleLift,
  TILE_GAP_PX,
  transitionSeconds,
  TRANSITION_S,
  TURN_S,
} from '../src/cinematic/engine/page';
import {
  BLEED_FROM,
  bleedAt,
  buildTimeline,
  chapterStarts,
  comicAt,
  drainAt,
  drainProgress,
  isComicShot,
  isComicText,
  letterboxAt,
  letteredOnReal,
  saturationAt,
  shotById,
  subtitleAt,
} from '../src/cinematic/engine/timeline';
import type { TimedShot } from '../src/cinematic/engine/types';
import { BRIDGE_ID, INTRO_SHOTS } from '../src/cinematic/shots';

const timeline = buildTimeline(INTRO_SHOTS);
const shot = (id: string): TimedShot => shotById(timeline, id) as TimedShot;
const bridge = shot(BRIDGE_ID);

describe('chapters and looks', () => {
  it('keeps seven chapters in order, the bridge opening chapter 2', () => {
    expect(chapterStarts(timeline).map((item) => item.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(bridge.chapter).toBe(2);
    expect(chapterStarts(timeline)[1].startS).toBe(bridge.startS);
    expect(timeline.shots[bridge.index - 1].id).toBe('s09c');
    expect(timeline.shots[bridge.index + 1].id).toBe('s10');
  });

  it('draws only chapter 1 as a comic: full strength there, none after the bridge', () => {
    for (const item of timeline.shots) {
      const comic = item.chapter === 1 || item.id === BRIDGE_ID;
      expect(isComicShot(item), item.id).toBe(comic);
      if (item.id === BRIDGE_ID) continue;
      for (const t of [0.05, item.durationS / 2, item.durationS - 1e-3]) {
        expect(comicAt(timeline, item.startS + t), item.id).toBe(comic ? 1 : 0);
      }
    }
  });

  it('shows every real shot in full colour, without cinema bars, words in the subtitle box', () => {
    for (const item of timeline.shots.filter((s) => s.index > bridge.index)) {
      expect(saturationAt(timeline, item.startS + 0.1), item.id).toBe(1);
      expect(saturationAt(timeline, item.endS - 1e-3), item.id).toBe(1);
      expect(item.keepOrange, item.id).toBe(false);
      expect(letterboxAt(timeline, item.startS + 0.3), item.id).toBe(0);
      expect(isComicText(item), item.id).toBe(false);
    }
    for (const item of timeline.shots.filter((s) => s.chapter === 1 && s.panels)) {
      expect(isComicText(item), item.id).toBe(true);
    }
  });

  it('leaves no paper insets and no sound words on the world shots', () => {
    for (const item of timeline.shots.filter((s) => s.stage === 'world')) {
      // The page that tore open at the doors and the window panels of the flight are gone.
      expect(item.panels?.some((panel) => panel.id === 'break' || panel.id === 'window')).not.toBe(
        true,
      );
      for (const cue of item.cues) expect(letteredOnReal(item, cue), cue.key).toBe(cue.type === 'verb');
    }
  });
});

describe('the bridge out of the office', () => {
  it('lasts 1.5 to 3 s, starts as the office comic and ends as the real look', () => {
    const drain = bridge.drain;
    expect(drain).toBeDefined();
    if (!drain) return;
    expect(drain.forS).toBeGreaterThanOrEqual(1.5);
    expect(drain.forS).toBeLessThanOrEqual(3);
    expect(drain.atS + drain.forS).toBeLessThanOrEqual(bridge.durationS);
    expect(bridge.scene).toBe(timeline.shots[bridge.index + 1].scene);
    expect(comicAt(timeline, bridge.startS)).toBe(1);
    expect(comicAt(timeline, bridge.startS + drain.atS)).toBe(1);
    expect(drainAt(timeline, bridge.startS + drain.atS + drain.forS / 2)).toBeCloseTo(0.5, 6);
    expect(comicAt(timeline, bridge.endS - 1e-4)).toBe(0);
    // Grey with orange as the only colour, like the office it leaves.
    expect(bridge.saturation).toBe(0);
    expect(bridge.keepOrange).toBe(true);
    expect(bridge.palette).toBe('noir');
    // No fade to black or white anywhere near it.
    expect(bridge.fadeIn).toBeUndefined();
    expect(bridge.fadeOut).toBeUndefined();
    expect(timeline.shots[bridge.index + 1].fadeIn).toBeUndefined();
  });

  it('draws the front of the drain as a thin edge, not as a soft blob', () => {
    expect(DRAIN_EDGE).toBeLessThanOrEqual(0.03);
    expect(DRAIN_WOBBLE).toBeLessThanOrEqual(0.05);
    // Half way: a pixel well inside is real, one well outside still comic.
    expect(drainMask(0.3, 0.5)).toBe(0);
    expect(drainMask(0.7, 0.5)).toBe(1);
    // The end reaches the farthest corner even where the edge wobbles outwards.
    expect(drainMask(1 + DRAIN_WOBBLE, 1)).toBe(0);
  });

  it('films the bridge and the first real shot as a room: a push-in, then in to the case', () => {
    const push = bridge.camera;
    expect(push?.kind).toBe('keys');
    if (push?.kind !== 'keys') return;
    const [from, to] = [push.keys[0], push.keys[push.keys.length - 1]];
    // From the door, at eye height, moving towards the bed: depth, not a flat top view.
    expect(from.position[1]).toBeLessThan(1.8);
    expect(Math.hypot(...to.position) ).toBeLessThan(Math.hypot(...from.position));
    const crane = shot('s10').camera;
    expect(crane?.kind).toBe('keys');
    if (crane?.kind !== 'keys') return;
    // s10 picks the picture up where the bridge leaves it and starts from rest.
    expect(crane.keys[0].position).toEqual(to.position);
    expect(crane.keys[0].look).toEqual(to.look);
    expect(crane.keys[0].fov).toBe(to.fov);
    expect(crane.keys[1].ease).toBe('smooth');
  });

  it('drains monotonically and never runs backwards', () => {
    let before = 0;
    for (let t = 0; t <= bridge.durationS; t += 0.05) {
      const k = drainProgress(bridge, t);
      expect(k).toBeGreaterThanOrEqual(before);
      before = k;
    }
    expect(before).toBe(1);
    expect(drainProgress({}, 1)).toBe(0);
  });

  it('spreads from the centre outwards: comic everywhere first, real everywhere at the end', () => {
    for (const d of [0, 0.3, 0.7, 1]) {
      expect(drainMask(d, 0)).toBe(1);
      expect(drainMask(d, 1)).toBe(0);
    }
    // Halfway the centre is real and the far corner still a comic.
    expect(drainMask(0, 0.5)).toBe(0);
    expect(drainMask(1, 0.5)).toBe(1);
    for (let d = 0; d < 1; d += 0.1) {
      expect(drainMask(d + 0.1, 0.5)).toBeGreaterThanOrEqual(drainMask(d, 0.5));
    }
    // Reduced motion: no moving front, the whole picture fades at once.
    expect(drainMask(0, 0.5, false)).toBe(0.5);
    expect(drainMask(1, 0.5, false)).toBe(0.5);
    // The warm rim on the front is a glow, not a flash.
    expect(DRAIN_RIM).toBeLessThanOrEqual(0.15);
  });

  it('grows the panel out of its page margin to the full screen by the end', () => {
    expect(bleedAt(0)).toBe(0);
    expect(bleedAt(BLEED_FROM)).toBe(0);
    expect(bleedAt(1)).toBe(1);
    const view = { x: 0, y: 0, width: 1600, height: 900 };
    const area = pageArea(1600, 900);
    expect(lerpRect(area, view, 0)).toEqual(area);
    expect(lerpRect(area, view, 1)).toEqual(view);
    const half = lerpRect(area, view, 0.5);
    expect(half.x).toBeCloseTo(area.x / 2, 6);
    expect(half.width).toBeCloseTo((area.width + 1600) / 2, 6);
  });

  it('can be skipped: N lands on it from the office and leaves it for the gate, Esc ends all', () => {
    const ready = { isReady: () => true, worldReady: () => true };
    const core = createCore(timeline, { ...ready, onHandover: () => {}, onFinish: () => {} });
    core.start();
    core.seek(shot('s05').startS + 1);
    expect(core.nextChapter()).toBe(true);
    expect(core.shot.id).toBe(BRIDGE_ID);
    core.advance(1);
    expect(core.nextChapter()).toBe(true);
    expect(core.shot.chapter).toBe(3);
    core.seek(bridge.startS + 1);
    core.skip();
    expect(core.handedOver).toBe(true);
    expect(core.skipped).toBe(true);
  });
});

describe('the lighter comic of the office', () => {
  it('prints clearly less ink, bands, dots and grain than the heavy look', () => {
    for (const key of ['ink', 'cel', 'dots', 'grain'] as const) {
      expect(COMIC_STYLE[key], key).toBeLessThan(HEAVY_STYLE[key]);
    }
    expect(COMIC_STYLE.cel).toBeLessThanOrEqual(0.3);
    expect(COMIC_STYLE.dots).toBeLessThanOrEqual(0.3);
    for (const palette of Object.values(PALETTES)) expect(palette.halftone).toBe('shadows');
  });

  it('keeps the shading smooth: no posterised jump at a band edge', () => {
    const grey = (v: number, style: ComicStyle = COMIC_STYLE): number =>
      comicColour([v, v, v], [v, v, v], PALETTES.noir, 3, 0, 0, false, style)[1];
    // Either side of the 0.44 band edge (perceptual lightness; 0.44 ** 2.2 linear).
    const edge = 0.44 ** 2.2;
    const light = Math.abs(grey(edge * 1.02) - grey(edge * 0.98));
    const heavy = Math.abs(grey(edge * 1.02, HEAVY_STYLE) - grey(edge * 0.98, HEAVY_STYLE));
    expect(light).toBeLessThan(heavy * 0.4);
    // A halftone dot in the shadows is an accent, not a hole in the tone.
    const dot = (style: ComicStyle = COMIC_STYLE): number => {
      const on = comicColour([0.01, 0.01, 0.01], [0, 0, 0], PALETTES.noir, 3, 0, 0, true, style);
      const off = comicColour([0.01, 0.01, 0.01], [0, 0, 0], PALETTES.noir, 3, 0, 0, false, style);
      return Math.abs(on[1] - off[1]);
    };
    expect(dot()).toBeLessThan(dot(HEAVY_STYLE) * 0.2);
    // Still a grey world from dark to paper.
    expect(grey(0.9)).toBeGreaterThan(grey(0.2));
    expect(grey(0.2)).toBeGreaterThan(grey(0.01));
  });
});

describe('real pages (engine/page.ts)', () => {
  it('fills the screen with the one picture of a shot, also when it was wide or round', () => {
    const view = { x: 0, y: 0, width: 1600, height: 900 };
    for (const rect of ['full', 'wide', 'splash'] as const) {
      const [box] = layoutReal([{ id: 'main', rect }], 1600, 900);
      expect(box.rect, rect).toEqual(view);
      expect(box.borderless).toBe(true);
    }
    const [round] = layoutReal([{ id: 'window', rect: 'full', shape: 'round' }], 1600, 900);
    expect(round.rect).toEqual(view);
    expect(round.shape).toBe('rect');
    expect(layoutReal(undefined, 1600, 900)[0].rect).toEqual(view);
    // The comic page keeps its margin for the same spec.
    expect(layoutPanels([{ id: 'main', rect: 'full' }], 1600, 900)[0].rect).toEqual(
      pageArea(1600, 900),
    );
  });

  it('keeps insets where the shot put them', () => {
    const lens = layoutReal(shot('s15').panels, 1600, 900).find((box) => box.id === 'lens');
    expect(lens?.shape).toBe('round');
    const spyglass = shot('s15').panels?.find(panel => panel.id === 'lens');
    expect(spyglass?.until).toBeGreaterThan(spyglass?.appear ?? 0);
    expect(spyglass?.until).toBeLessThan(shot('s15').durationS);
    expect(lens?.rect.width).toBeCloseTo(lens?.rect.height ?? 0, 6);
    const seal = layoutReal(shot('mg4r').panels, 1600, 900).find((box) => box.id === 'seal');
    expect(seal).toEqual(layoutPanels(shot('mg4r').panels, 1600, 900).find((b) => b.id === 'seal'));
  });

  it('has no split screen and no panel on black after the office', () => {
    const screen = { x: 0, y: 0, width: 1600, height: 900 };
    for (const item of timeline.shots.filter((s) => !isComicShot(s) && s.stage === 'studio')) {
      const boxes = layoutReal(item.panels, 1600, 900);
      const pictures = boxes.filter((box) => box.content !== 'dom' && !box.from);
      if (pictures.length === 0) continue;
      // The first picture fills the screen: by its rectangle, or by bleeding past it.
      const first = pictures[0];
      expect(first.bleed === true || first.rect.width === screen.width, item.id).toBe(true);
      expect(first.borderless, item.id).toBe(true);
      // Any further live picture is a small inset, never the other half of a split screen.
      for (const other of pictures.slice(1)) {
        expect(other.rect.width, item.id).toBeLessThan(screen.width * 0.35);
      }
    }
  });

  it('bleeds the tray of a minigame to the screen edges and keeps its own rectangle', () => {
    for (const id of ['s14a', 'mg4']) {
      const real = layoutReal(shot(id).panels, 1600, 900);
      const laid = layoutPanels(shot(id).panels, 1600, 900);
      expect(real[0].bleed, id).toBe(true);
      expect(real[0].rect, id).toEqual(laid[0].rect);
      expect(real.slice(1).every((box) => box.content === 'dom' && !box.bleed), id).toBe(true);
    }
    expect(layoutReal(shot('s13').panels, 1600, 900)[0].bleed).toBeUndefined();
    // The cabin conversations occupy a single full-screen live panel.
    for (const id of ['s11b', 's11c', 's13']) {
      const real = layoutReal(shot(id).panels, 1600, 900);
      expect(real.map((box) => box.content), id).toEqual(['live']);
      expect(real[0].rect.width, id).toBe(1600);
    }
  });

  it('lifts the subtitle box above a row of tiles and nowhere else', () => {
    const tiles = layoutReal(shot('mg4').panels, 1600, 900);
    const top = Math.min(...tiles.slice(1).map((box) => box.rect.y));
    expect(subtitleLift(tiles, 900)).toBeCloseTo(900 - top + TILE_GAP_PX, 6);
    expect(subtitleLift(layoutReal(shot('s14a').panels, 1600, 900), 900)).toBeGreaterThan(200);
    for (const id of ['s10', 's13', 's19', 'mg4r', 's11p', 's11b']) {
      expect(subtitleLift(layoutReal(shot(id).panels, 1600, 900), 900), id).toBe(0);
    }
  });

  it('gives the page turn into the bridge time to be seen', () => {
    expect(TURN_S).toBeGreaterThanOrEqual(0.8);
    expect(TURN_S).toBeLessThanOrEqual(1.2);
    expect(transitionSeconds('turn', false)).toBe(TURN_S);
    expect(transitionSeconds('crossfade', false)).toBe(TRANSITION_S);
    expect(transitionSeconds('cut', false)).toBe(0);
    // The drain waits for the turn, and stays inside 1.5 to 3 s.
    expect(bridge.drain?.atS ?? 0).toBeGreaterThanOrEqual(TURN_S);
  });

  it('cuts or dissolves between real shots; printed pages still turn', () => {
    expect(leavingTransition(shot('s05c'))).toBe('grow');
    expect(leavingTransition(shot('s09c'))).toBe('turn');
    expect(leavingTransition(shot('z1'))).toBe('turn');
    expect(leavingTransition(shot('s13'))).toBe('crossfade');
    expect(leavingTransition(shot('s16'))).toBe('crossfade');
    expect(leavingTransition(shot('t10'))).toBe('cut');
    expect(leavingTransition(shot('s10'))).toBe('crossfade');
    for (const item of timeline.shots.filter((s) => !isComicShot(s) && s.kind !== 'page')) {
      expect(['cut', 'crossfade'], item.id).toContain(leavingTransition(item));
    }
  });
});

describe('words after the office', () => {
  it('puts captions and speech into the subtitle box with the speaker named', () => {
    const cap = shot('s11').cues.find((cue) => cue.key === 'cabin.s11.pilot.1');
    expect(subtitleAt(timeline, shot('s11').startS + (cap?.atS ?? 0) + 0.1)?.text).toBe(cap?.text);
    // PACK! (s10) says nothing: its words are sound words and tags on the things.
    for (const t of [0.5, 2, 4.5]) expect(subtitleAt(timeline, shot('s10').startS + t)).toBeNull();
    const guide = shot('s22').cues.find((cue) => cue.key === 'arrival.s22.guide');
    const said = subtitleAt(timeline, shot('s22').startS + (guide?.atS ?? 0) + 0.1);
    expect(said?.speaker).toBe('GUIDE');
    expect(said?.text).toBe(guide?.text);
    // The office keeps its lettering: no subtitle there.
    expect(subtitleAt(timeline, shot('s05').startS + 2)).toBeNull();
  });

  it('gives two speakers at once a row and a name tag each', () => {
    const s19b = shot('s19b');
    const deck = s19b.cues.find((cue) => cue.key === 'cabin.s19b.deck');
    const both = subtitleAt(timeline, s19b.startS + (deck?.atS ?? 0) + 0.2);
    expect(both?.parts?.map((part) => part.speaker)).toEqual(['NEIGHBOUR', 'PLAYER']);
    expect(both?.parts?.[1].text).toBe('Deck?');
    const one = subtitleAt(timeline, s19b.startS + 0.6);
    expect(one?.parts).toBeUndefined();
    expect(one?.speaker).toBe('NEIGHBOUR');
  });

  it('comes out of the tunnel from black, without a white flash', () => {
    expect(shot('s25c').fadeOut?.color).toBe('black');
    expect(shot('s26').fadeIn?.color).toBe('black');
    expect(shot('s26').fadeIn?.seconds ?? 0).toBeGreaterThanOrEqual(1);
    for (const item of timeline.shots) {
      expect(item.fadeIn?.color === 'white' || item.fadeOut?.color === 'white', item.id).toBe(false);
    }
  });

  it('keeps the Momo quote over the bay with its source', () => {
    const s26 = shot('s26');
    const quote = s26.cues.find((cue) => cue.key === 'quote.momo.q1');
    const said = subtitleAt(timeline, s26.startS + (quote?.atS ?? 0) + 0.1);
    expect(said?.text).toBe(quote?.text);
  });

  it('letters only a minigame verb and words printed on a page', () => {
    const z4 = shot('z4');
    const pumpkin = z4.cues.find((cue) => cue.key === 'zine.z4.pumpkin');
    expect(pumpkin && letteredOnReal(z4, pumpkin)).toBe(true);
    // Lettered on its page, so not doubled in the subtitle box.
    expect(subtitleAt(timeline, z4.startS + (pumpkin?.atS ?? 0) + 0.1)).toBeNull();
    // ?comic=0 has no lettering: there the subtitle box says it.
    expect(subtitleAt(timeline, z4.startS + (pumpkin?.atS ?? 0) + 0.1, false)?.text).toContain(
      pumpkin?.text ?? '?',
    );
    const mg4 = shot('mg4');
    const verb = mg4.cues.find((cue) => cue.key === 'mg4.verb.roll');
    expect(verb && letteredOnReal(mg4, verb)).toBe(true);
    const result = shot('mg4r');
    const say = result.cues.find((cue) => cue.key === 'mg4.result.say');
    expect(say && letteredOnReal(result, say)).toBe(false);
  });
});
