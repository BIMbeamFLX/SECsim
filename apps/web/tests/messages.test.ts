import { afterEach, describe, expect, it, vi } from 'vitest';
import { OBJECTIVES } from '../src/objectives/data';
import { createMessages } from '../src/ui/messages';
import { createW1Flags } from '../src/week1/flags';
import { createInbox } from '../src/week1/inbox';

function setup() {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
  const flags = createW1Flags(null);
  const load = () => createInbox(flags, storage);
  return { flags, data, inbox: load(), load };
}

describe('the W1 inbox', () => {
  it('pings only once per delivery and dismisses the preview without reading the mail', () => {
    const { inbox, load } = setup();
    inbox.start('catch-key');
    expect(inbox.preview()?.from).toBe('Scarf');
    inbox.start('sleep');
    expect(inbox.preview()?.from).toBe('Franchovy');
    inbox.dismiss();
    inbox.start('sleep');
    expect(inbox.preview()).toBeNull();
    expect(inbox.unread()).toBe(2);
    const restored = load();
    restored.start('sleep');
    expect(restored.preview()).toBeNull();
    expect(restored.unread()).toBe(2);
    restored.open();
    expect(restored.unread()).toBe(0);
  });

  it('preserves replies from another tab when a stale tab advances the story', () => {
    const { inbox, load } = setup();
    inbox.start('catch-key');
    const other = load();
    other.start('catch-key');
    inbox.open();
    expect(inbox.reply('catch-key')).toBe(true);
    other.start('sleep');
    expect(other.unread()).toBe(1);
    const restored = load();
    restored.start('sleep');
    expect(restored.open().find(m => m.step === 'catch-key')?.status).toBe('replied');
  });

  it('backfills a resumed day quietly, without future spoilers or out-of-order replies', () => {
    const { inbox, load } = setup();
    inbox.start('unknown');
    expect(inbox.open()).toEqual([]);
    inbox.start('market-coffee');
    expect(inbox.preview()?.text).toMatch(/Juros.*tin/);
    expect(inbox.unread()).toBe(1);
    expect(inbox.open().map((m) => m.day)).not.toContain('friday');
    expect(inbox.reply('bank-ticket')).toBe(false);
    inbox.start('bedside-notes');
    expect(inbox.preview()?.text).toContain('21 seconds');
    const earlier = load();
    earlier.start('catch-key');
    expect(earlier.open().map((m) => m.step)).toEqual(['catch-key']);
    expect(earlier.reply('bedside-notes')).toBe(false);
  });

  it('delivers in story order every day and follows the player’s earlier choices', () => {
    const { flags, inbox } = setup();
    flags.set('bolo-retry');
    flags.set('coffee-invite-bot');
    flags.set('poncha-story');
    for (const goal of OBJECTIVES) inbox.start(goal.id);
    const mail = inbox.open();
    expect(new Set(mail.map((m) => m.day)).size).toBe(6);
    expect(mail).toHaveLength(24);
    expect(mail.filter(m => m.note)).toHaveLength(10);
    const text = (step: string) => mail.find((item) => item.step === step)?.text;
    expect(text('hear-kickoff')).toContain('Two bolos');
    expect(text('taxi-home')).toContain('story');
    expect(text('to-lido')).toContain('LGTM');
    expect(text('bbq-friday')).toContain('printer');
    expect(mail[0].step).toBe('bedside-notes');
    expect(mail.at(-1)?.step).toBe('catch-key');
  });

  it('renders local Nostr notes, responds once and follows optional purchases', () => {
    vi.stubGlobal('document', { createElement: () => new Node() });
    const { inbox, flags, load } = setup();
    flags.set('ofen');
    flags.set('bank-swap');
    inbox.start('notices-0600');
    expect(inbox.preview()?.from).toContain('Nostr');
    const app = createMessages(inbox);
    app.show();
    const texts = (app.page as unknown as Node).all().map(n => n.textContent);
    expect(texts).toContain('Nostr note · simulated');
    expect(texts.join(' ')).toContain('basil');
    expect(inbox.reply('notices-0600')).toBe(true);
    const resumed = load();
    resumed.start('sleep-thu');
    expect(resumed.preview()?.text).toContain('fee on the fee');
    expect(resumed.reply('notices-0600')).toBe(false);
    expect(resumed.open().find(m => m.step === 'notices-0600')?.status).toBe('replied');
  });

  it('keeps the other choices and works without usable storage', () => {
    const { data, load } = setup();
    data.set('secsim.messages.v1', '{broken');
    for (const inbox of [load(), createInbox(createW1Flags(null), null)]) {
      inbox.start('bbq-friday');
      const text = inbox.open().map((m) => m.text).join(' ');
      expect(text).toContain('bakery receipt');
      expect(text).toContain('bigger lemon');
      expect(text).toContain('Two taps');
      expect(text).not.toMatch(/Two bolos|payroll|printer|in the future/);
    }
  });
});

class Node {
  className = '';
  textContent = '';
  children: Node[] = [];
  onclick?: () => void;
  append(child: Node): void { this.children.push(child); }
  replaceChildren(): void { this.children = []; }
  setAttribute(): void {}
  scrollIntoView(): void {}
  all(): Node[] { return [this, ...this.children.flatMap((node) => node.all())]; }
}

afterEach(() => vi.unstubAllGlobals());

it('reads on opening the app and keeps both sides of a one-tap reply on reload', () => {
  vi.stubGlobal('document', { createElement: () => new Node() });
  const { inbox, load } = setup();
  const app = createMessages(inbox);
  const page = app.page as unknown as Node;
  app.show();
  expect(page.children[0].textContent).toBe('No messages yet.');
  inbox.start('catch-key');
  expect(app.unread()).toBe(1);
  app.show();
  expect(app.unread()).toBe(0);
  expect(inbox.preview()).toBeNull();
  page.all().find((node) => node.className === 'msg-reply')!.onclick!();
  expect(inbox.reply('catch-key')).toBe(false);
  const restored = load();
  restored.start('catch-key');
  const reopened = createMessages(restored);
  reopened.show();
  const nodes = (reopened.page as unknown as Node).all();
  expect(nodes.some((node) => node.className === 'msg-reply')).toBe(false);
  expect(nodes.map((node) => node.textContent)).toEqual(
    expect.arrayContaining(['How’s the view?', 'It’s looking down on the interns.']),
  );
});
