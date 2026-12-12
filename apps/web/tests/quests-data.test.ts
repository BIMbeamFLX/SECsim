/**
 * The quest rows (src/quests/quests.data.ts, week 1 in week1.data.ts): one chain over the story
 * steps the director runs and one Demo Day per week. Texts that exist elsewhere in code are
 * imported, never copied.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DAYS } from '../src/calendar/days';
import { COLLECTIBLES } from '../src/collectibles/data';
import { LOCKIN_REWARD } from '../src/lockin';
import { PINGPONG_REWARD } from '../src/minigames';
import { welcomeNote, welcomePlan, WELCOME } from '../src/minigames/pingpong/welcome';
import { MISSIONS } from '../src/missions/rules';
import { OBJECTIVES, STORY } from '../src/objectives/data';
import { isDemoDay } from '../src/quests/log';
import { QUESTS } from '../src/quests/quests.data';

const SOURCE = ['quests.data.ts', 'week1.data.ts']
  .map((file) => readFileSync(join(import.meta.dirname, '../src/quests', file), 'utf8'))
  .join('\n');
const quest = (id: string) => QUESTS.find((entry) => entry.id === id);

describe('the quest rows', () => {
  it('have unique quest ids and unique step ids, at least one step each', () => {
    const ids = QUESTS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    const steps = QUESTS.flatMap((entry) => entry.steps);
    expect(new Set(steps).size).toBe(steps.length);
    for (const entry of QUESTS) expect(entry.steps.length).toBeGreaterThan(0);
  });

  it('carry exactly the objectives the director runs, in its order, all resumable', () => {
    const objectives = OBJECTIVES.map((def) => def.id);
    const directed = QUESTS.flatMap((entry) => entry.steps).filter((id) => objectives.includes(id));
    expect(directed).toEqual(objectives.filter((id) => id !== STORY.last));
    const resumable: readonly string[] = STORY.resumable;
    for (const id of directed) expect(resumable.includes(id) || id in STORY.resumeAs).toBe(true);
    // Free time is the chain's end, not a task.
    expect(QUESTS.flatMap((entry) => entry.steps)).not.toContain(STORY.last);
  });

  it('are all main quests, with one Demo Day on Friday per week and week 1 day by day', () => {
    expect(QUESTS.every((entry) => entry.kind === 'main')).toBe(true);
    for (let week = 1; week <= 6; week += 1) {
      const demos = QUESTS.filter((entry) => entry.week === week && isDemoDay(entry));
      expect(demos.map((entry) => entry.id)).toEqual([`demo-w${week}`]);
      expect(demos[0]?.day).toBe('friday');
    }
    const weeks = QUESTS.map((entry) => entry.week);
    expect(weeks).toEqual([...weeks].sort((a, b) => a - b));
    // Week 1 walks Sunday to Friday, and Friday night comes after its Demo Day.
    const week1 = QUESTS.filter((entry) => entry.week === 1);
    const days = week1.map((entry) => DAYS.indexOf(entry.day));
    expect(days).toEqual([...days].sort((a, b) => a - b));
    expect(new Set(week1.map((entry) => entry.day))).toEqual(new Set(DAYS));
    expect(week1.map((entry) => entry.id).slice(-4)).toEqual([
      'lock-in',
      'welcome-match',
      'demo-w1',
      'friday-night',
    ]);
  });

  it('require only earlier quests', () => {
    QUESTS.forEach((entry, index) => {
      const earlier = QUESTS.slice(0, index).map((other) => other.id);
      for (const id of entry.requires ?? []) expect(earlier).toContain(id);
    });
    expect(quest('demo-w1')?.requires).toEqual(['lock-in', 'welcome-match']);
    for (let week = 2; week <= 6; week += 1) {
      expect(quest(`demo-w${week}`)?.requires).toEqual([`demo-w${week - 1}`]);
    }
  });

  it('end on the signals the code has', () => {
    for (const id of ['sunday', 'walk', 'barbecue', 'heist-coffee', 'heist-crate']) {
      expect(quest(id)?.endsOn, id).toEqual({ kind: 'step' });
    }
    expect(quest('heist-ticket')?.endsOn).toEqual({ kind: 'step' });
    expect(quest('friday-night')?.endsOn).toEqual({ kind: 'step' });
    expect(quest('kickoff')?.endsOn).toEqual({ kind: 'talk', id: 'kickoff' });
    expect(quest('kickoff')?.opens).toBe('talk:kickoff');
    expect(quest('welcome-match')?.endsOn).toEqual({ kind: 'collectible', id: PINGPONG_REWARD });
    expect(quest('lock-in')?.endsOn).toEqual({ kind: 'collectible', id: LOCKIN_REWARD });
    // Mapsky's pitch is week 2 content now: no quest of week 1 waits for it.
    expect(QUESTS.some((entry) => entry.id === 'pitch')).toBe(false);
    expect(quest('demo-w1')?.endsOn).toEqual({ kind: 'show' });
    for (let week = 2; week <= 6; week += 1) {
      expect(quest(`demo-w${week}`)?.endsOn).toEqual({ kind: 'phone-game', week });
      expect(quest(`demo-w${week}`)?.opens).toBe(`phone:${week}`);
    }
  });

  it('take the week 2 to 6 titles and log sentences from the phone games, not as copies', () => {
    for (let week = 2; week <= 6; week += 1) {
      const mission = MISSIONS[week - 1]!;
      expect(quest(`demo-w${week}`)?.title).toBe(mission.title);
      expect(quest(`demo-w${week}`)?.understand).toBe(mission.result);
    }
    const literals = [...SOURCE.matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)].map((match) => match[2]);
    expect(literals).toContain('Demo Day');
    for (const mission of MISSIONS) {
      expect(literals).not.toContain(mission.title);
      expect(literals).not.toContain(mission.result);
    }
    // Week 1 ends with the show, not with the levada game on the phone.
    expect(quest('demo-w1')?.title).not.toBe(MISSIONS[0].title);
    expect(quest('demo-w1')?.understand).toBeUndefined();
  });

  it('reward collectibles that exist, and log the line the welcome match really shows', () => {
    const known = COLLECTIBLES.map((item) => item.id);
    for (const entry of QUESTS) if (entry.reward) expect(known).toContain(entry.reward);
    expect(quest('welcome-match')?.reward).toBe(PINGPONG_REWARD);
    expect(quest('lock-in')?.reward).toBe(LOCKIN_REWARD);
    const lgtm = welcomePlan(WELCOME.lgtmAfter);
    expect(lgtm.lgtm).toBe(true);
    expect(quest('welcome-match')?.shortcut?.line).toBe(welcomeNote(true, lgtm, 0));
  });

  it('keep player text short and in the house terms', () => {
    for (const entry of QUESTS) {
      const texts = [entry.title, entry.shortcut?.line, entry.understand];
      for (const text of texts) {
        if (text === undefined) continue;
        expect(text.length).toBeGreaterThan(0);
        expect(text.length).toBeLessThanOrEqual(100);
        expect(text).not.toMatch(/blockchain|crypto/i);
      }
    }
    expect(SOURCE).not.toMatch(/blockchain|crypto/i);
  });
});
