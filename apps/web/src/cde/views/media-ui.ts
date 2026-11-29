/** Small widgets of the media view: players, copy buttons, coverage bars, downloads. */
import { GAME, type MediaFile } from '../api';
import { fmtInt, h } from '../dom';

/** URL of a file below the public folder. */
export function publicUrl(path: string): string {
  return GAME + path.split('/').map(encodeURIComponent).join('/');
}

/** URL of any media file the page can fetch: public ones from the game, the rest via the CDE. */
export function mediaUrl(file: MediaFile): string {
  if (file.where === 'public') return publicUrl(file.path);
  // vite.cde.config.ts serves (dev) and copies (build) repo media at __cde/media/<path>.
  return `./__cde/media/${file.path.split('/').map(encodeURIComponent).join('/')}`;
}

const VIDEO_EXT = /\.(webm|mp4|mov)$/i;

/** An audio or video player for `url`, chosen by the file extension of `path`. */
export function player(path: string, url: string): HTMLElement {
  if (VIDEO_EXT.test(path)) {
    return h('video', {
      class: 'cde-media-video', src: url, controls: true, preload: 'metadata', title: path,
    });
  }
  return h('audio', {
    class: 'cde-media-audio', src: url, controls: true, preload: 'none', title: path,
  });
}

/** A small button that copies `text` to the clipboard. */
export function copyButton(text: string, label = 'Copy'): HTMLElement {
  const el = h('button', {
    class: 'cde-btn cde-btn--small', type: 'button', text: label, title: `Copy ${text}`,
  });
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    const done = (msg: string) => {
      el.textContent = msg;
      setTimeout(() => (el.textContent = label), 900);
    };
    if (!navigator.clipboard) return done('n/a');
    navigator.clipboard.writeText(text).then(() => done('copied'), () => done('failed'));
  });
  return el;
}

/** `voiced / total` with a bar; phosphor when complete. */
export function coverage(voiced: number, total: number): HTMLElement {
  const pct = total === 0 ? 0 : (100 * voiced) / total;
  return h('span', { class: 'cde-media-cov', title: `${pct.toFixed(0)} % voiced` },
    h('span', { class: 'cde-media-bar' },
      h('span', {
        class: `cde-media-bar__fill${voiced === total && total > 0 ? ' is-full' : ''}`,
        style: `width: ${pct}%`,
      })),
    h('span', { class: 'cde-media-cov__num', text: `${fmtInt(voiced)} / ${fmtInt(total)}` }));
}

/** Offer `text` as a download named `name`. */
export function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
