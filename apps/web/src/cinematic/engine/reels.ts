import { APP_BASE } from '../../assets';
import type { ShotSpec } from './types';

/** The desk after DECLINE shows the player's earned flowers. Never bake a player's result. */
export function fixedShot(shot: ShotSpec): boolean {
  return !shot.handover && !shot.minigame && !shot.prompt && shot.id !== 's07';
}

/** Keep a small sliding window of native video buffers, including across minigames. */
export function createReels(stage: HTMLElement, shots: readonly ShotSpec[]) {
  const order = shots.map((shot) => fixedShot(shot) ? shot.id : null);
  const clips = new Map<string, HTMLVideoElement>();
  let current: HTMLVideoElement | undefined;
  const failed = new Set<string>();
  let stalled = 0;
  function load(id: string) {
    const clip = document.createElement('video');
    clip.className = 'cin-reel';
    clip.hidden = true;
    clip.playsInline = true;
    clip.preload = 'auto';
    clip.muted = true;
    clip.src = new URL('films/' + id + '.mp4', APP_BASE).href;
    stage.after(clip);
    clips.set(id, clip);
  }
  function release(id: string) {
    const clip = clips.get(id);
    if (!clip) return;
    if (current === clip) stop();
    clips.delete(id);
    clip.pause();
    clip.removeAttribute('src');
    clip.load();
    clip.remove();
  }

  function warm(index: number) {
    const ahead: string[] = [];
    for (let i = index; i < order.length && ahead.length < 4; i++) {
      const id = order[i];
      if (id && !failed.has(id)) ahead.push(id);
    }
    for (const id of clips.keys()) if (!ahead.includes(id)) release(id);
    for (const id of ahead) if (!clips.has(id)) load(id);
  }
  warm(0);

  function stop() {
    if (!current) return;
    stalled = 0;
    current.pause();
    current.hidden = true;
    current = undefined;
  }

  return {
    /** Called in the key/pointer gesture so the first line is allowed to play with sound. */
    start(muted: boolean) {
      const opening = clips.get('c00');
      if (!opening) return;
      current = opening;
      opening.muted = muted;
      void opening.play().catch(() => { opening.muted = true; });
    },
    warm,
    ready(id: string) {
      const clip = clips.get(id);
      return !!clip && !clip.error && (clip.readyState >= 3 || clip.ended);
    },
    /** Follow decoded audio through long GPU uploads. Never rewind speech to a late frame. */
    step(id: string, localS: number, durationS: number, dt: number) {
      if (!current || current !== clips.get(id) || current.hidden || current.error) return;
      if (current.ended) return durationS - localS;
      const elapsed = current.currentTime - localS;
      stalled = elapsed > 0 || current.paused ? 0 : stalled + dt;
      if (stalled > 2) {
        failed.add(id);
        release(id);
        return;
      }
      return Math.max(0, Math.min(durationS - localS, elapsed));
    },
    show(id: string, localS: number, muted: boolean, seek: boolean) {
      const clip = clips.get(id);
      if (current !== clip) stop();
      if (!clip) return false;
      if (document.hidden) {
        clip.pause();
        return current === clip;
      }
      if (clip.error) {
        stop();
        return false;
      }
      if (!this.ready(id) && clip.hidden) return false;
      const jump = seek || (clip.hidden && (localS > 0.25 || clip.ended));
      current = clip;
      clip.hidden = false;
      clip.muted = muted || id !== 'c00';
      if (jump && Math.abs(clip.currentTime - localS) > 0.1) clip.currentTime = localS;
      if (clip.paused && !clip.ended) {
        void clip.play().catch(() => {
          if (clip !== current) return;
          failed.add(id);
          release(id);
        });
      }
      return true;
    },
    mute(muted: boolean) {
      const opening = clips.get('c00');
      if (opening) opening.muted = muted;
    },
    pause() { current?.pause(); },
    stop,
    dispose() {
      for (const id of clips.keys()) release(id);
    },
  };
}
