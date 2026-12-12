import { afterEach, describe, expect, it, vi } from 'vitest';
import { createReels, fixedShot } from '../src/cinematic/engine/reels';
import { INTRO_CUT } from '../src/cinematic/shots';

vi.mock('../src/assets', () => ({ APP_BASE: 'https://preview.invalid/game/' }));

function fixture() {
  const videos: HTMLVideoElement[] = [];
  vi.stubGlobal('document', {
    hidden: false,
    createElement: () => ({
      readyState: 4, currentTime: 0, paused: true, error: null,
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; },
      remove: vi.fn(), removeAttribute: vi.fn(), load: vi.fn(),
    }),
  });
  const stage = { after: (clip: HTMLVideoElement) => videos.push(clip) };
  const reels = createReels(stage as unknown as HTMLElement, INTRO_CUT);
  return { reels, videos, opening: videos[0]! };
}

afterEach(() => vi.unstubAllGlobals());

describe('local intro films', () => {
  it('does not replay speech after a slow game frame and seeks on explicit jumps', () => {
    const { reels, opening } = fixture();
    reels.start(false);
    opening.currentTime = 1.7;
    expect(reels.show('c00', 0, false, false)).toBe(true);
    expect(reels.step('c00', 0, 21, 0.1)).toBe(1.7);
    reels.show('c00', 7, false, true);
    expect(opening.currentTime).toBe(7);
    reels.mute(true);
    expect(opening.muted).toBe(true);
    reels.show('s01', 0, false, false);
    expect(opening.paused && opening.hidden).toBe(true);
  });

  it('silences a pending start on skip and falls back when a clip fails', () => {
    const { reels, opening } = fixture();
    Object.assign(opening, { readyState: 0 });
    reels.start(false);
    reels.stop();
    expect(opening.paused).toBe(true);
    Object.assign(opening, { error: { code: 4 } });
    expect(reels.show('c00', 0, false, false)).toBe(false);
  });

  it('never replaces player choices, earned flowers, results or the first ride', () => {
    expect(INTRO_CUT.filter(s => !fixedShot(s)).map(s => s.id)).toEqual([
      'mg1', 'mg1r', 's07', 's08', 's08b', 's14a', 'mg4', 'mg4r', 'swap', 's24', 's27',
    ]);
  });

  it('buffers four clips, releases old videos on jumps and drops stalled clips', () => {
    const { reels, videos, opening } = fixture();
    expect(videos).toHaveLength(4);
    const landing = INTRO_CUT.findIndex(s => s.id === 's15');
    reels.warm(landing);
    reels.warm(landing);
    expect(opening.remove).toHaveBeenCalledOnce();
    expect(videos).toHaveLength(8);
    expect(videos[4]!.src).toBe('https://preview.invalid/game/films/s15.mp4');
    expect(reels.show('s15', 0, false, false)).toBe(true);
    expect(videos[4]!.muted).toBe(true);
    for (let i = 0; i < 25; i++) reels.step('s15', 0, 8.5, 0.1);
    expect(reels.ready('s15')).toBe(false);
    reels.dispose();
    for (const clip of videos) expect(clip.remove).toHaveBeenCalledOnce();
  });
});
