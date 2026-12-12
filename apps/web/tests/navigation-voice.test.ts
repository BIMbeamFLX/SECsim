/**
 * The navigation's subtitle queue (src/navigation/voice.ts): lines by priority, the lines of a
 * group together, a line that waited too long dropped. The story's leash lines go through it.
 */
import { describe, expect, it } from 'vitest';
import { createVoiceQueue } from '../src/navigation/voice';

describe('voice queue', () => {
  function run() {
    const shown: { speaker: string; text: string; at: number }[] = [];
    let now = 0;
    let external = 0;
    const queue = createVoiceQueue(
      (speaker, text) => shown.push({ speaker, text, at: now }),
      () => 2,
      () => external,
    );
    const step = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 0.1) {
        now += 0.1;
        external = Math.max(external - 0.1, 0);
        queue.update(0.1);
      }
    };
    return { shown, queue, step, setExternal: (s: number) => { external = s; } };
  }

  it('says the answer after its question', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: 'BRAINORB', text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: 'YOU', text: 'A', priority: 1, group: 'x' });
    step(6);
    expect(shown.map((s) => `${s.speaker}:${s.text}`)).toEqual(['BRAINORB:Q', 'YOU:A']);
    expect(shown[1].at - shown[0].at).toBeGreaterThanOrEqual(2);
  });

  it('a line of priority 2 and up cuts a lower group short and drops its answer', () => {
    const { shown, queue, step } = run();
    queue.push({ speaker: 'BRAINORB', text: 'Q', priority: 1, group: 'x' });
    queue.push({ speaker: 'YOU', text: 'A', priority: 1, group: 'x' });
    step(0.5);
    queue.push({ speaker: 'LGTM', text: 'Wrong way.', priority: 3 });
    step(6);
    expect(shown.map((s) => s.text)).toEqual(['Q', 'Wrong way.']);
  });

  it("a low line waits for someone else's line, a line of priority 2 and up does not", () => {
    const { shown, queue, step, setExternal } = run();
    setExternal(3);
    queue.push({ speaker: 'BRAINORB', text: 'chat', priority: 1 });
    step(1);
    expect(shown).toHaveLength(0);
    queue.push({ speaker: 'LGTM', text: 'urgent', priority: 3 });
    step(0.2);
    expect(shown.map((s) => s.text)).toEqual(['urgent']);
    step(6);
    expect(shown.map((s) => s.text)).toEqual(['urgent', 'chat']);
  });

  it('drops a line that waited too long', () => {
    const { shown, queue, step, setExternal } = run();
    setExternal(20);
    queue.push({ speaker: 'BRAINORB', text: 'old', priority: 1, maxWaitS: 5 });
    step(25);
    expect(shown).toHaveLength(0);
    expect(queue.busy).toBe(false);
  });
});
