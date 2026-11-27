import { describe, expect, it } from 'vitest';
import { createTalk, everydayIndex, type TalkMachine } from '../src/taxi/talk';
import { TALK } from '../src/taxi/talk.data';

/** Run until the talk asks or ends; the events of the way. */
function until(talk: TalkMachine, phase: 'ask' | 'done', maxS = 600): string[] {
  const seen: string[] = [];
  for (let t = 0; t < maxS && talk.state.phase !== phase; t += 0.5) {
    for (const event of talk.step(0.5)) seen.push(event.type);
  }
  return seen;
}

describe('CONVINCE!', () => {
  it('says yes after at most three objections, whatever the answers', () => {
    const talk = createTalk();
    for (let i = 0; i < 3 && talk.state.phase !== 'done'; i += 1) {
      until(talk, 'ask');
      if (talk.state.phase !== 'ask') break;
      expect(talk.answer(2)).toBe(true);
    }
    until(talk, 'done');
    expect(talk.state.phase).toBe('done');
    expect(talk.state.lit).toBe(TALK.sign.length);
    expect(talk.state.way).toBe('answers');
  });

  it('the sticker is an instant yes', () => {
    const talk = createTalk();
    until(talk, 'ask');
    expect(talk.sticker()).toBe(true);
    expect(talk.sticker()).toBe(false);
    expect(talk.state.lit).toBe(TALK.sign.length);
    until(talk, 'done');
    expect(talk.state.way).toBe('sticker');
  });

  it('the timeout picks the everyday answer', () => {
    const talk = createTalk();
    until(talk, 'ask');
    talk.step(TALK.timeoutS + 0.1);
    expect(talk.state.timeouts).toBe(1);
    expect(talk.state.picks).toEqual([everydayIndex(TALK, 0)]);
    until(talk, 'done');
    expect(talk.state.phase).toBe('done');
  });

  it('keeps every line at 100 characters and avoids banned words', () => {
    const lines = [
      ...TALK.opening,
      ...TALK.sticker.lines,
      ...TALK.yes,
      TALK.gift,
      ...TALK.objections.flatMap((o) => [
        { speaker: TALK.driver, text: o.ask },
        ...o.answers.flatMap((a) => [
          { speaker: 'YOU', text: a.text },
          { speaker: TALK.driver, text: a.reply },
        ]),
      ]),
    ];
    for (const line of lines) {
      expect(line.text.length, line.text).toBeLessThanOrEqual(100);
      expect(line.text, line.text).not.toMatch(/crypto|blockchain/i);
    }
  });
});
