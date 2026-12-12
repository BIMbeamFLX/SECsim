import { afterEach, describe, expect, it, vi } from 'vitest';
import { ART2D, resetArt2dLoads } from '../src/art2d';
import { createTunnelStill, followBlack, TUNNEL_STILL } from '../src/world/walk/still';

/** A node of the fake HUD: its class, style and the node laid after it. */
interface FakeNode {
  className: string;
  style: Record<string, string> & { cssText: string };
  next: FakeNode | null;
  removed: boolean;
  after(node: FakeNode): void;
  remove(): void;
}

function fakeNode(className = ''): FakeNode {
  const node: FakeNode = {
    className,
    style: { cssText: '', opacity: '' },
    next: null,
    removed: false,
    after(other) {
      node.next = other;
    },
    remove() {
      node.removed = true;
    },
  };
  return node;
}

describe('the rabbit hole still', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetArt2dLoads();
  });

  it('follows the black in and out, and is over once the black came and went', () => {
    expect(followBlack(0, false)).toEqual({ opacity: 0, seen: false, over: false });
    expect(followBlack(0.5, false)).toEqual({ opacity: 0.5, seen: false, over: false });
    expect(followBlack(1, false)).toEqual({ opacity: 1, seen: true, over: false });
    expect(followBlack(0.3, true)).toEqual({ opacity: 0.3, seen: true, over: false });
    expect(followBlack(0, true)).toEqual({ opacity: 0, seen: true, over: true });
    expect(ART2D[TUNNEL_STILL.key]).toEqual({
      path: 'art2d/ui/rabbit-hole.webp',
      width: 1664,
      height: 936,
      alpha: false,
    });
  });

  it('stays out without a picture or without the black', () => {
    const still = createTunnelStill({} as HTMLElement);
    still.preload();
    expect(still.show()).toBe(false);
  });

  it("lies just over the hub's black once the picture is in, and goes with the black", async () => {
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 1664;
        onload: (() => void) | null = null;
        set src(_url: string) {
          queueMicrotask(() => this.onload?.());
        }
      },
    );
    const frames: (() => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (tick: () => void) => frames.push(tick));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.stubGlobal('document', { createElement: () => fakeNode() });
    const taxi = fakeNode('taxi-black');
    const hub = fakeNode('taxi-black');
    const container = {
      querySelectorAll: () => [taxi, hub],
    } as unknown as HTMLElement;
    const still = createTunnelStill(container);
    still.preload();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(still.show()).toBe(true);
    expect(taxi.next).toBeNull();
    const node = hub.next as FakeNode;
    expect(node.className).toBe('walk-tunnel-still');
    expect(node.style.backgroundImage).toContain('art2d/ui/rabbit-hole.webp');
    const run = (black: number) => {
      hub.style.opacity = String(black);
      frames.shift()?.();
    };
    run(0.4);
    expect(node.style.opacity).toBe('0.4');
    run(1);
    run(0.5);
    expect(node.removed).toBe(false);
    run(0);
    expect(node.removed).toBe(true);
    expect(frames).toHaveLength(0);
    still.hide();
  });
});
