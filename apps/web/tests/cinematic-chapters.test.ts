import { describe, expect, it } from 'vitest';
import { islandVoice } from '../src/cinematic/engine/audio';
import { createCore } from '../src/cinematic/engine/core';
import { musicAt, previousPage } from '../src/cinematic/engine/director';
import { layoutPanels, PAGE_PANEL, slideOut } from '../src/cinematic/engine/page';
import {
  buildTimeline,
  comicAt,
  cuesAt,
  letterboxAt,
  shotById,
} from '../src/cinematic/engine/timeline';
import type { TimedShot } from '../src/cinematic/engine/types';
import { dissolvedFrame } from '../src/cinematic/engine/worldcomic';
import {
  bowlerOnSeat,
  CABIN_PANEL_CAMERA,
  FUSELAGE,
  greyPassenger,
  neighbourSeated,
  panelRoll,
  POV_SHOTS,
  wallX,
} from '../src/cinematic/scenes/cabin/layout';
import { LINES } from '../src/cinematic/script/lines';
import { READING, readS } from '../src/cinematic/script/reading';
import { pageReadS } from '../src/cinematic/script/text';
import { INTRO_SHOTS, ZINE_TURN_S } from '../src/cinematic/shots';
import { usesPurple, ZINE_LINES, ZINE_PAGES } from '../src/cinematic/zine/pages';

const timeline = buildTimeline(INTRO_SHOTS);
const shot = (id: string): TimedShot => shotById(timeline, id) as TimedShot;

describe('chapter 3: the gate and the zine', () => {
  const pages = timeline.shots.filter((item) =>
    (ZINE_PAGES as readonly string[]).includes(item.id),
  );

  it('reads the zine as click-advance pages z0 to z6 at the gate, before take-off', () => {
    expect(pages.map((item) => item.id)).toEqual([...ZINE_PAGES]);
    expect(pages.every((item) => item.advance === 'click')).toBe(true);
    // The seat pocket is a page of its own too (jury: 339 characters in 7.7 s on one page).
    const pocket = shot('s11p');
    expect(pocket.advance).toBe('click');
    expect(pocket.chapter).toBe(3);
    expect(pocket.index).toBe(shot('s11').index + 1);
    for (const page of pages) {
      expect(page.chapter, page.id).toBe(3);
      expect(page.scene, page.id).toBe('cabin');
      expect(page.textAt, page.id).toBe(ZINE_TURN_S);
    }
    // Before take-off: the first flight shot follows the last page.
    expect(timeline.shots[pages[pages.length - 1].index + 1].id).toBe('s12');
  });

  it('turns each page after the reading time of every word on it; auto-turn under 62 s', () => {
    for (const page of pages) {
      // A page holds for all its printed words as one block (margin notes and small print
      // too), from the turn: the jury read z5 in 6.6 s, too short for its words.
      const words = page.cues.map((cue) => cue.text);
      const printed = ZINE_TURN_S + pageReadS(words) + READING.tailS;
      expect(page.durationS, page.id).toBeCloseTo(printed, 9);
      expect(page.durationS, page.id).toBeGreaterThanOrEqual(page.needS - 1e-9);
      const timed = page.cues.filter((cue) => !cue.glance && !cue.prop);
      expect(timed.length, page.id).toBeGreaterThan(0);
      for (const cue of timed) {
        const end = cue.atS + cue.durationS + READING.tailS;
        expect(end, `${page.id} ${cue.key}`).toBeLessThanOrEqual(page.durationS + 1e-9);
      }
    }
    const total = pages.reduce((sum, page) => sum + page.durationS, 0);
    // A click turns on early; the auto-turn is the slow reader's path.
    expect(total).toBeLessThanOrEqual(62);
    expect(shot('z5').durationS).toBeGreaterThanOrEqual(8.5);
  });

  it('lists every word of a page in its drawing or in its shot, purple only from Z5 on', () => {
    for (const id of ZINE_PAGES) {
      const page = shot(id);
      const keys = page.cues.map((cue) => cue.key);
      for (const key of [...ZINE_LINES[id].timed, ...ZINE_LINES[id].glance]) {
        expect(keys, `${id} ${key}`).toContain(key);
      }
      expect(usesPurple(id), id).toBe(id === 'z5' || id === 'z6');
    }
  });

  it('ends a page on a click and goes back one page on the left arrow', () => {
    const core = createCore(timeline, { isReady: () => true, worldReady: () => true });
    core.start();
    const z2 = shot('z2');
    core.seek(z2.startS + 1);
    expect(core.complete()).toBe(true);
    expect(core.shot.id).toBe('z3');
    expect(previousPage(timeline, core.shot.index)?.id).toBe('z2');
    expect(previousPage(timeline, shot('z0').index)).toBeNull();
  });

  it('films the ellipsis of seat 4B: the left panel is captured before he sits there', () => {
    const s11b = shot('s11b');
    const left = s11b.panels?.find((panel) => panel.id === 'left');
    expect(left?.content).toBe('still');
    expect(neighbourSeated('s11b', left?.stillAt ?? 0)).toBe(false);
    expect(neighbourSeated('s11b', 1)).toBe(true);
    expect(neighbourSeated('s11', 3)).toBe(false);
  });
});

describe('the Grey Gentleman in 2C and the cabin cameras', () => {
  it('fades him with every declined card, leaves an outline in the wind, then his bowler', () => {
    expect(greyPassenger('s11', 0)).toBeGreaterThan(0);
    expect(greyPassenger('s11', 8) as number).toBeGreaterThan(greyPassenger('s11', 0) as number);
    for (let declined = 0; declined <= 8; declined += 1) {
      const gate = greyPassenger('s11', declined) as number;
      expect(greyPassenger('s16', declined) as number).toBeGreaterThan(gate);
    }
    expect(greyPassenger('s19', 0)).toBeNull();
    expect(bowlerOnSeat('s19')).toBe(true);
    expect(bowlerOnSeat('s16')).toBe(false);
  });

  it('keeps every v2 panel camera inside the cabin, with a camera for every cabin panel', () => {
    for (const [key, pose] of Object.entries(CABIN_PANEL_CAMERA)) {
      const [x, y, z] = pose.pos;
      expect(Math.abs(x), key).toBeLessThan(wallX(y));
      expect(y, key).toBeGreaterThan(0.5);
      expect(y, key).toBeLessThan(2.2);
      expect(z, key).toBeGreaterThan(FUSELAGE.frontZ);
      expect(z, key).toBeLessThan(FUSELAGE.backZ);
    }
    for (const item of timeline.shots.filter((s) => s.scene === 'cabin' && s.panels)) {
      for (const panel of item.panels ?? []) {
        // DOM panels and stills of a kept copy have no camera of their own.
        if ((panel.content ?? 'live') === 'dom' || panel.from) continue;
        const key = `${item.id}.${panel.id}`;
        expect(CABIN_PANEL_CAMERA[key], key).toBeDefined();
      }
    }
  });

  it('tilts the crosswind panels only without reduced motion; POV shots hide the player', () => {
    expect(panelRoll('s16', 'cups', false)).not.toBe(0);
    expect(panelRoll('s16', 'tower', false)).toBe(-panelRoll('s16', 'cups', false));
    expect(panelRoll('s16', 'cups', true)).toBe(0);
    expect(panelRoll('s13', 'main', false)).toBe(0);
    for (const id of ['s14', 's16', 's19b']) expect(POV_SHOTS.has(id), id).toBe(true);
  });
});

describe('flight, touchdown and the pickup in comic-lite', () => {
  const world = timeline.shots.filter((item) => item.stage === 'world' && !item.handover);
  const handover = timeline.shots.find((item) => item.handover) as TimedShot;

  it('draws every world shot of the film as a comic page without cinema bars', () => {
    for (const item of world) {
      expect(item.comic, item.id).toBe(1);
      expect(item.letterbox, item.id).toBe(false);
    }
    // The page margin replaced the bars, so none slide in over the first playable seconds.
    for (let t = 0; t < handover.durationS; t += 0.1) {
      expect(letterboxAt(timeline, handover.startS + t)).toBe(0);
    }
  });

  it('dissolves the comic at the end of s26b: 0 at the handover, words read before', () => {
    const last = timeline.shots[handover.index - 1];
    expect(last.id).toBe('s26b');
    const dissolve = last.dissolveS ?? 0;
    expect(dissolve).toBeGreaterThanOrEqual(1.5);
    expect(comicAt(timeline, last.startS + 0.1)).toBe(1);
    expect(comicAt(timeline, last.endS - dissolve - 1e-3)).toBeCloseTo(1, 6);
    expect(comicAt(timeline, last.endS - 1e-4)).toBeLessThan(1e-3);
    expect(comicAt(timeline, handover.startS)).toBe(0);
    for (const cue of last.cues.filter((item) => !item.glance && !item.prop)) {
      expect(cue.atS + cue.durationS, cue.key).toBeLessThanOrEqual(last.durationS - dissolve);
    }
  });

  it('slides the frame and the insets off the screen as the comic goes', () => {
    const view = { width: 1280, height: 720 };
    const frame = { x: 25, y: 25, width: 1230, height: 670 };
    expect(dissolvedFrame(frame, view, 1)).toEqual(frame);
    const gone = dissolvedFrame(frame, view, 0);
    expect(gone.x).toBeLessThan(0);
    expect(gone.y).toBeLessThan(0);
    expect(gone.x + gone.width).toBeGreaterThan(view.width);
    expect(gone.y + gone.height).toBeGreaterThan(view.height);
    const inset = { x: 40, y: 300, width: 240, height: 360 };
    expect(slideOut(inset, 1280, 0)).toEqual(inset);
    const out = slideOut(inset, 1280, 1);
    expect(out.x + out.width).toBeLessThan(0);
    const right = slideOut({ x: 1000, y: 300, width: 240, height: 240 }, 1280, 1);
    expect(right.x).toBeGreaterThan(1280);
  });

  it('pre-warms the short final behind the crosswind, and keeps the pizza for the plane', () => {
    const s16 = shot('s16');
    expect(s16.prewarm).toBe('s17');
    expect(timeline.shots[s16.index + 1].id).toBe('s17');
    expect(shot('s17').stage).toBe('world');
    const kept = shot('s05c').panels?.find((panel) => panel.keep === 'pizza');
    const shown = shot('s13').panels?.find((panel) => panel.from === 'pizza');
    expect(kept).toBeDefined();
    expect(shown?.content).toBe('still');
    expect(shot('s13').startS).toBeGreaterThan(shot('s05c').startS);
  });

  it('never names a panel like the page itself, and keeps insets inside the screen', () => {
    for (const item of timeline.shots) {
      for (const panel of item.panels ?? []) expect(panel.id, item.id).not.toBe(PAGE_PANEL);
      for (const box of layoutPanels(item.panels, 1280, 720)) {
        expect(box.rect.x, `${item.id}.${box.id}`).toBeGreaterThanOrEqual(0);
        expect(box.rect.x + box.rect.width, `${item.id}.${box.id}`).toBeLessThanOrEqual(1280.01);
      }
    }
  });

  it('answers the riddle with Momo over the bay, the quote on screen for its reading time', () => {
    const s26 = shot('s26');
    const quote = s26.cues.find((cue) => cue.key === 'quote.momo.q1');
    expect(quote).toBeDefined();
    expect(quote?.durationS ?? 0).toBeGreaterThanOrEqual(readS(quote?.text ?? '') - 1e-9);
    expect(cuesAt(s26, (quote?.atS ?? 0) + 0.1, null).map((cue) => cue.key)).toContain(
      'quote.momo.q1',
    );
  });
});

describe('skip from anywhere', () => {
  it('lands in the end state from every chapter, a zine page and the dissolve', () => {
    const points = [
      ...timeline.shots.filter((s, i, all) => i === 0 || all[i - 1].chapter !== s.chapter),
      shot('z3'),
      shot('s26b'),
    ];
    for (const point of points) {
      const handed: string[] = [];
      const core = createCore(timeline, {
        isReady: () => true,
        worldReady: () => true,
        onHandover: () => handed.push(point.id),
      });
      core.start();
      core.seek(point.startS + Math.min(1, point.durationS / 2));
      core.skip();
      expect(core.phase, point.id).toBe('done');
      expect(core.handedOver, point.id).toBe(true);
      expect(core.skipped, point.id).toBe(true);
      expect(core.timeS, point.id).toBe(timeline.durationS);
      expect(handed, point.id).toEqual([point.id]);
    }
  });

  it('waits for the world when the skip comes before it is loaded', () => {
    let world = false;
    const core = createCore(timeline, { isReady: () => true, worldReady: () => world });
    core.start();
    core.skip();
    expect(core.phase).toBe('holding');
    expect(core.handedOver).toBe(false);
    world = true;
    core.advance(0.016);
    expect(core.phase).toBe('done');
    expect(core.handedOver).toBe(true);
  });
});

describe('music and the sound chain', () => {
  it('starts the island beat at the window and keeps it to the handover', () => {
    expect(musicAt(timeline, 0)).toBeNull();
    expect(musicAt(timeline, shot('s05').index)).toBe('INTRO_GREY');
    expect(musicAt(timeline, shot('mg2').index)).toBe('INTRO_LIFT');
    for (const item of timeline.shots.filter((s) => s.index >= shot('s14').index)) {
      expect(musicAt(timeline, item.index), item.id).toBe('INTRO_ISLAND');
    }
  });

  it('plays the office tick as the hi-hat: tk · tk · tss over a soft kick', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(islandVoice)).toEqual([
      'kick',
      'tick',
      null,
      'tick',
      'kick',
      'tick',
      null,
      'open',
    ]);
    expect(islandVoice(8)).toBe('kick');
  });
});

describe('the texts of chapters 3 to 7', () => {
  it('uses every line of the gate, the flight and the pickup in a shot or a drawing', () => {
    const used = new Set(
      INTRO_SHOTS.flatMap((item) => [
        ...(item.text ?? []).flatMap((cue) =>
          typeof cue === 'string' ? [cue] : 'pause' in cue ? [] : [cue.key],
        ),
        item.hold ?? '',
        item.hint ?? '',
      ]),
    );
    // Lines drawn by sets or shown after the handover: the signs of the forecourt, the goal,
    // Gigi's soft blocker line.
    const drawn = new Set([
      'arrival.s20.sign.arrivals',
      'arrival.s20.sign.belt',
      'arrival.s27.goal',
      'arrival.s27.blocker',
    ]);
    const chapters = LINES.filter((item) =>
      /^(cabin\.s1|zine\.z|sky\.|arrival\.|mg5\.)/.test(item.key),
    );
    expect(chapters.length).toBeGreaterThan(60);
    for (const item of chapters) {
      expect(used.has(item.key) || drawn.has(item.key), item.key).toBe(true);
    }
  });
});
