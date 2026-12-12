import { APP_BASE } from '../../assets';

/** Only fixed shots are baked. Missing or unplayable media always falls back to the live set. */
const LANDING = ['s15', 's16', 's17', 's18'];

export function createReels(stage: HTMLElement) {
  const clips = new Map<string, HTMLVideoElement>();
  let current: HTMLVideoElement | undefined;
  let requested = false;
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
  load('c00');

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
    warmFlight() {
      if (requested) return;
      requested = true;
      for (const id of LANDING) load(id);
    },
    ready(id: string) {
      const clip = clips.get(id);
      return !!clip && !clip.error && clip.readyState >= 2;
    },
    /** Follow decoded audio through long GPU uploads. Never rewind speech to a late frame. */
    step(id: string, localS: number, durationS: number, dt: number) {
      if (!current || current !== clips.get(id) || current.hidden || current.error) return;
      if (current.ended) return durationS - localS;
      const elapsed = current.currentTime - localS;
      stalled = elapsed > 0 || current.paused ? 0 : stalled + dt;
      if (stalled > 2) {
        current.remove();
        clips.delete(id);
        stop();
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
          stop();
          clips.delete(id);
          clip.remove();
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
      stop();
      for (const clip of clips.values()) {
        clip.pause();
        clip.removeAttribute('src');
        clip.load();
        clip.remove();
      }
      clips.clear();
    },
  };
}
