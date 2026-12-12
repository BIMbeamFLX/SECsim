import { afterEach, describe, expect, it, vi } from 'vitest';
import { WELCOME } from '../src/minigames/pingpong/welcome';
import { beats as friday } from '../src/objectives/week1/friday.data';
import { beats as monday } from '../src/objectives/week1/monday-am.data';
import { showClues, SLIPS } from '../src/week1/evidence';
import { FRIDAY_LINES } from '../src/week1/friday/lines.data';
import { BANK } from '../src/week1/heist/lines.data';
import { RELAY } from '../src/week1/heist/market-relay.data';

class Node {
  children: Node[] = [];
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};
  className = '';
  textContent = '';
  innerHTML = '';

  append(child: Node): void { this.children.push(child); }
  setAttribute(key: string, value: string): void { this.attributes[key] = value; }
  words(): string[] { return this.children.map((child) => child.textContent); }
}

function render(kind: Parameters<typeof showClues>[1], retry = false): Node[] {
  vi.stubGlobal('document', { createElement: () => new Node() });
  const host = new Node();
  showClues(host as unknown as HTMLElement, kind, retry);
  return host.children;
}

function seconds(stamp: string): number {
  const [h, m, s] = stamp.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

afterEach(() => vi.unstubAllGlobals());

describe('W1 clock evidence', () => {
  it.each(SLIPS)('puts the phone 21 seconds ahead at %s', (_id, _title, local, phone) => {
    expect(seconds(phone) - seconds(local)).toBe(21);
  });

  it('agrees with the annex, bank drawer, relay, borrowed handheld and barbecue', () => {
    const [bakery, tin, tap] = SLIPS;
    const annex = monday.find((beat) => beat.id === 'annex')!;
    const lock = annex.steps.find((step) => step.speaker?.startsWith('PHONE'));
    expect(lock?.speaker).toContain(bakery[3]);
    expect(lock?.text).toContain(bakery[2]);
    expect(BANK.slip).toContain(bakery[2]);
    expect(RELAY.stamp).toContain(`Tin ${tin[2]}`);
    expect(RELAY.stamp).toContain(`Phone ${tin[3]}`);
    expect(WELCOME.consoleSync).toBe(tin[2]);
    expect(FRIDAY_LINES.bbqCaption).toContain(tap[2].slice(0, 5));
  });

  it('ties the spare bolo to the retry reply alone', () => {
    const bakery = monday.flatMap((b) => b.steps).find((s) => s.exchange?.evidence === 'bakery');
    const replay = friday.flatMap((b) => b.steps).find((s) => s.exchange?.evidence === 'clocks');
    expect(bakery?.exchange?.replies.map((r) => r.remember)).toEqual(['bolo-retry', undefined]);
    expect(replay?.exchange?.recall?.flag).toBe('bolo-retry');
  });

  it.each([
    [false, 'one', 'single bolo', 'RESERVED'],
    [true, 'two', 'two bolos', 'KEEP THE SPARE'],
  ] as const)('changes the box but preserves all three clock pairs on retry=%s',
    (retry, count, label, lid) => {
      const [box, row, lcd] = render('clocks', retry);
      expect(box.dataset.count).toBe(count);
      expect(box.attributes.role).toBe('img');
      expect(box.attributes['aria-label']).toContain(label);
      expect(box.children[0].innerHTML).toContain('<svg');
      expect(box.children[1].textContent).toBe(`${lid} · D.L.`);
      expect(row.children.map((paper) => paper.words())).toEqual(
        SLIPS.map(([, title, local, phone]) => [title, `LOCAL ${local}`, `PHONE ${phone}`]),
      );
      expect(lcd.textContent).toContain(WELCOME.consoleSync);
      expect(lcd.textContent).toContain('SYNCED TO TIN');
    });

  it('shows only the paid order and expired phone at the bakery', () => {
    const [order, phone] = render('bakery');
    expect(order.words()).toEqual(['SÉ BAKERY · VOUCHER 01', 'PAID  08:59:39']);
    expect(phone.words()).toEqual(['EXPIRED', '09:00:00']);
  });

  it('shows the calendar copies separately and keeps unrelated scenes free of slips', () => {
    expect(render('calendar').map((node) => node.textContent)).toEqual(['YOUR PHOTO', 'BANK COPY']);
    expect(render('guide')).toEqual([]);
    expect(render('cat')).toEqual([]);
  });
});
