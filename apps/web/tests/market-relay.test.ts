import { describe, expect, it } from 'vitest';
import { createMarketRelay } from '../src/week1/heist/market-relay';

class Node extends EventTarget {
  children: Node[] = [];
  dataset: Record<string, string> = {};
  props = new Map<string, string>();
  style = { setProperty: (name: string, value: string) => this.props.set(name, value) };
  className = '';
  textContent = '';
  disabled = false;
  removed = false;
  ownerDocument = { createElement: (tag: string): Node => new Node(tag) };

  constructor(readonly tag: string) { super(); }
  append(child: Node): void { this.children.push(child); }
  remove(): void { this.removed = true; }
  setAttribute(): void {}
  child(tag: string): Node { return this.children.find((child) => child.tag === tag)!; }
}

function open(boxed: boolean) {
  const hud = new Node('div');
  const relay = createMarketRelay(hud as unknown as HTMLElement, boxed)!;
  const panel = hud.child('section');
  const route = panel.child('div');
  const links = () => route.children.filter((c) => c.tag === 'i' && c.className === 'live').length;
  return { relay, panel, route, links, button: panel.child('button') };
}

describe('the market mesh teaser', () => {
  it.each([true, false])('relays one message across two hops (boxed = %s)', (boxed) => {
    const { relay, panel, route, links, button } = open(boxed);
    expect(route.children.at(-1)?.textContent).toBe(boxed ? 'Flat' : 'Nephew');
    expect(panel.dataset.phase).toBe('ready');
    expect(links()).toBe(0);
    expect(relay.prompt).toBe('E · Relay message');
    if (boxed) relay.update(0, true);
    else button.dispatchEvent(new Event('click'));
    expect(panel.dataset.phase).toBe('relaying');
    expect(links()).toBe(1);
    expect(relay.prompt).toBe('Relaying…');
    expect(relay.update(0.5, true)).toBe(false);
    expect(links()).toBe(2);
    expect(relay.update(0.5, true)).toBe(false);
    expect(panel.dataset.phase).toBe('delivered');
    expect(panel.child('output').textContent).toMatch(/08:32:00.*08:32:21/);
    expect(relay.update(2.5, true)).toBe(true);
    relay.dispose();
    expect(panel.removed).toBe(true);
  });

  it('carries the packet across both links on game time, including a pause mid-hop', () => {
    const { relay, route } = open(false);
    const [a, b] = route.children.filter((node) => node.tag === 'i');
    relay.update(0, true);
    relay.update(0.25, false);
    relay.update(0, false);
    expect(a.props.get('--hop')).toBe('0.5');
    expect(b.props.has('--hop')).toBe(false);
    relay.update(0.5, false);
    expect(a.props.get('--hop')).toBe('1');
    expect(b.props.get('--hop')).toBe('0.5');
    relay.update(2, false);
    expect(b.props.get('--hop')).toBe('1');
    relay.dispose();
  });

  it('delivers and exits on its own if the player takes no action', () => {
    const { relay, panel } = open(false);
    for (let frame = 0; frame < 40; frame++) relay.update(0.1, false);
    expect(panel.dataset.phase).toBe('relaying');
    expect(relay.update(1, false)).toBe(false);
    expect(panel.dataset.phase).toBe('delivered');
    expect(relay.update(2.5, false)).toBe(true);
    relay.dispose();
  });

  it('does not leave a clickable relay behind when interrupted', () => {
    const { relay, panel, button } = open(true);
    relay.dispose();
    button.dispatchEvent(new Event('click'));
    expect(panel.removed).toBe(true);
    expect(panel.dataset.phase).toBe('ready');
  });
});
