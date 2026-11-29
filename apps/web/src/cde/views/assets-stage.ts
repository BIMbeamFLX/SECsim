/**
 * A viewer that survives a re-render: main disposes the view and renders it again after every
 * index change (a board item, an edit). The released viewer waits briefly; when the next
 * render asks for the same URL it gets the live viewer back (camera, clip and toggles intact)
 * instead of loading the model again. Otherwise it is disposed.
 */
import { h } from '../dom';
import { createViewer, type Viewer, type ViewerInfo } from '../viewer';

/** How long a released viewer waits for the next render. */
const KEEP_MS = 4000;

interface Kept {
  url: string;
  stage: HTMLElement;
  viewer: Viewer;
  ready: Promise<ViewerInfo>;
  timer: number;
}

let kept: Kept | null = null;

function drop(): void {
  if (!kept) return;
  clearTimeout(kept.timer);
  kept.viewer.dispose();
  kept = null;
}

/** A stage element with a viewer showing `url`; call `release` from the view's dispose. */
export function viewerStage(cls: string, url: string): {
  stage: HTMLElement; viewer: Viewer; ready: Promise<ViewerInfo>; reused: boolean;
  release: () => void;
} {
  let mine: Kept;
  const reused = kept !== null && kept.url === url;
  if (reused && kept) {
    clearTimeout(kept.timer);
    mine = kept;
    kept = null;
    mine.stage.className = cls;
  } else {
    drop();
    const stage = h('div', { class: cls });
    const viewer = createViewer(stage);
    mine = { url, stage, viewer, ready: viewer.load(url), timer: 0 };
  }
  // A load replaced or failed shows in the stage overlay; callers handle the rejection.
  mine.ready.catch(() => undefined);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    drop();
    mine.stage.remove();
    mine.timer = window.setTimeout(() => {
      if (kept === mine) drop();
    }, KEEP_MS);
    kept = mine;
  };
  return { stage: mine.stage, viewer: mine.viewer, ready: mine.ready, reused, release };
}
