/** Detail pane of the assets view: preview, facts, users, board. */
import { GAME, getIndex, type AssetFile } from '../api';
import { fmtBytes, fmtInt, h } from '../dom';
import { href } from '../router';
import { loadGame, people } from '../sources';
import type { Viewer } from '../viewer';
import { boardPanel, loreLink } from '../widgets';
import { extOf, folderOf } from './assets-model';
import { viewerStage } from './assets-stage';

/** Viewer toggles kept across re-renders. */
const toggles = { skeleton: false, wireframe: false, clip: null as string | null };

/** URL of a game file. */
export function assetUrl(path: string): string {
  return GAME + path.split('/').map(encodeURIComponent).join('/');
}

const IMAGE = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'avif']);
const AUDIO = new Set(['mp3', 'ogg', 'opus', 'wav', 'm4a', 'flac']);
const VIDEO = new Set(['webm', 'mp4']);
const FONT = new Set(['woff2', 'woff', 'ttf', 'otf']);
const NO_VIEW = new Set(['hdr', 'exr', 'ktx2', 'basis', 'dds']);

/** A button that copies `text`. */
export function copyButton(label: string, text: string): HTMLButtonElement {
  const btn = h('button', { class: 'cde-btn cde-btn--small', type: 'button', text: label });
  btn.addEventListener('click', () => {
    const done = (msg: string) => {
      btn.textContent = msg;
      setTimeout(() => (btn.textContent = label), 900);
    };
    if (!navigator.clipboard) return done('no clipboard');
    navigator.clipboard.writeText(text).then(() => done('copied'), () => done('failed'));
  });
  return btn;
}

function toggleBtn(label: string, on: boolean, set: (on: boolean) => void): HTMLButtonElement {
  const btn = h('button', {
    class: on ? 'cde-btn cde-btn--small cde-btn--primary' : 'cde-btn cde-btn--small',
    type: 'button', text: label, 'aria-pressed': String(on),
  });
  btn.addEventListener('click', () => {
    const next = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(next));
    btn.classList.toggle('cde-btn--primary', next);
    set(next);
  });
  return btn;
}

/** Viewer controls: skeleton, wireframe and one button per clip (plus 'rest'). */
export function viewerControls(viewer: Viewer, clips: string[], rigged: boolean,
  state: { skeleton: boolean; wireframe: boolean; clip: string | null }): HTMLElement {
  const bar = h('div', { class: 'cde-toolbar cde-viewer-bar' });
  if (rigged) {
    bar.append(toggleBtn('skeleton', state.skeleton, (on) => {
      state.skeleton = on;
      viewer.setSkeleton(on);
    }));
  }
  bar.append(toggleBtn('wireframe', state.wireframe, (on) => {
    state.wireframe = on;
    viewer.setWireframe(on);
  }));
  if (clips.length > 0) {
    const clipBtns: HTMLButtonElement[] = [];
    const mark = () => {
      for (const b of clipBtns) {
        b.classList.toggle('cde-btn--primary', (b.dataset.clip ?? null) === (state.clip ?? ''));
      }
    };
    const add = (label: string, clip: string | null) => {
      const b = h('button', {
        class: 'cde-btn cde-btn--small', type: 'button', text: label,
        dataset: { clip: clip ?? '' }, title: clip === null ? 'Rest pose' : `Play ${clip}`,
      });
      b.addEventListener('click', () => {
        state.clip = clip;
        viewer.play(clip);
        mark();
      });
      clipBtns.push(b);
      bar.append(b);
    };
    bar.append(h('span', { class: 'cde-muted', text: 'clips' }));
    add('rest', null);
    for (const c of clips) add(c, c);
    mark();
  }
  return bar;
}

function factRow(label: string, value: string | Node, cls = ''): HTMLTableRowElement {
  return h('tr', null, h('th', { text: label }), h('td', { class: cls }, value));
}

function preview(a: AssetFile, disposers: (() => void)[]): HTMLElement {
  const ext = extOf(a.path);
  const url = assetUrl(a.path);
  if (ext === 'glb' || ext === 'gltf') {
    const { stage, viewer, ready, reused, release } = viewerStage('cde-assets-stage', url);
    const wrap = h('div', null, stage);
    disposers.push(release);
    viewer.setSkeleton(toggles.skeleton);
    viewer.setWireframe(toggles.wireframe);
    ready.then((info) => {
      const clip = toggles.clip !== null && info.clips.includes(toggles.clip) ? toggles.clip : null;
      toggles.clip = clip;
      if (clip && !reused) viewer.play(clip);
      wrap.append(viewerControls(viewer, info.clips, info.joints > 0, toggles),
        h('div', {
          class: 'cde-muted',
          text: `measured: ${fmtInt(info.triangles)} tris · ${info.meshes} meshes · `
            + `box ${info.size.map((v) => v.toFixed(2)).join(' × ')}`,
        }));
    }, (error: Error) => {
      if (error.name !== 'AbortError') console.warn('cde: preview failed', a.path, error);
    });
    return wrap;
  }
  if (IMAGE.has(ext)) {
    return h('div', { class: 'cde-assets-img' },
      h('img', { src: url, alt: a.path, loading: 'lazy' }));
  }
  if (AUDIO.has(ext)) return h('audio', { controls: true, preload: 'metadata', src: url });
  if (VIDEO.has(ext)) {
    return h('video', { class: 'cde-assets-video', controls: true, preload: 'metadata', src: url });
  }
  if (FONT.has(ext)) {
    const family = `cde-font-${a.path.replace(/[^a-z0-9]/gi, '-')}`;
    const sample = h('div', {
      class: 'cde-assets-font', style: `font-family: '${family}', monospace`,
      text: 'Sovereign Engineering Cohort · 0123456789 · Zarco\'s Drift',
    });
    new FontFace(family, `url(${url})`).load().then((face) => {
      document.fonts.add(face);
      disposers.push(() => document.fonts.delete(face));
    }, () => (sample.textContent = 'The browser could not load this font.'));
    return sample;
  }
  if (NO_VIEW.has(ext)) {
    return h('p', {
      class: 'cde-card cde-muted',
      text: `.${ext} cannot be shown in the browser without a decoder; facts only.`,
    });
  }
  return h('p', { class: 'cde-muted' }, 'No preview for this type. ',
    h('a', { href: url, target: '_blank', text: 'Open the file' }));
}

/** Roster and story files that make a person (sources.ts people()), by id. */
const PERSON_DIRS: Record<string, string> = {
  roster: 'assets/models/roster/', story: 'models/story/',
};

/** NPCs whose model file this is; filled once the game data has loaded. */
function usedBy(a: AssetFile, alive: () => boolean): HTMLElement {
  const box = h('div', { class: 'cde-muted', text: 'checking NPC models…' });
  loadGame().then((game) => {
    if (!alive()) return;
    const users = people(game, getIndex())
      .filter((p) => p.modelPath === a.path || p.def?.model === a.path
        || p.source.some((s) => `${PERSON_DIRS[s] ?? '\0'}${p.id}.glb` === a.path));
    if (users.length === 0) {
      box.textContent = 'No NPC or roster character uses this file as its model.';
      return;
    }
    box.className = '';
    box.replaceChildren(...users.map((p) => h('div', null,
      h('a', {
        class: 'cde-btn cde-btn--small', href: href('npcs', p.id), text: `npc:${p.id} · ${p.name}`,
      }),
      p.modelPath === a.path ? '' : h('span', {
        class: 'cde-muted', text: ` (its ${folderOf(a.path)} file; the NPC view shows `
          + `${p.modelPath})`,
      }))));
  }, () => (box.textContent = 'Game data failed to load.'));
  return box;
}

/** On demand: lore strings that contain the file name or the path. */
function loreSearch(a: AssetFile): HTMLElement {
  const file = a.path.slice(a.path.lastIndexOf('/') + 1);
  const out = h('div');
  const btn = h('button', {
    class: 'cde-btn cde-btn--small', type: 'button',
    text: `search lore strings for "${file}"`,
  });
  btn.addEventListener('click', () => {
    const hits = getIndex().lore.flatMap((f) => f.strings
      .filter((s) => s.text.includes(file) || s.text.includes(a.path))
      .map((s) => ({ file: f.file, s })));
    out.replaceChildren(
      h('div', {
        class: 'cde-muted',
        text: `${hits.length} lore string(s) contain "${file}" or the full path. `
          + 'Paths built in code (template strings, constants) are not in the lore index.',
      }),
      ...hits.slice(0, 50).map((hit) => h('div', { class: 'cde-assets-hit' },
        loreLink(hit.file, hit.s.line), h('span', { class: 'cde-mono', text: hit.s.text }))),
    );
  });
  return h('div', null, btn, out);
}

/** The detail pane for one asset; call the returned dispose before replacing it. */
export function assetDetail(a: AssetFile): { el: HTMLElement; dispose: () => void } {
  const disposers: (() => void)[] = [];
  let alive = true;
  const g = a.glb;
  const facts = h('table', { class: 'cde-table cde-assets-facts' },
    h('tbody', null,
      factRow('path', h('span', { class: 'cde-mono', text: a.path })),
      factRow('kind', a.kind),
      factRow('folder', folderOf(a.path)),
      factRow('size', `${fmtBytes(a.bytes)} (${fmtInt(a.bytes)} B)`),
      g ? [
        factRow('triangles', fmtInt(g.triangles)),
        factRow('meshes', String(g.meshes)),
        factRow('materials', String(g.materials)),
        factRow('textures', String(g.textures)),
        factRow('joints', g.joints > 0 ? String(g.joints) : '0 (not rigged)'),
        factRow('clips', g.clips.length ? g.clips.join(', ') : 'none'),
        factRow('extensions', g.extensions.length ? g.extensions.join(', ') : 'none'),
        factRow('licence note', g.copyright.trim() || 'none in the file (asset.copyright empty)',
          g.copyright.trim() ? '' : 'cde-warn'),
      ] : [],
    ));
  const el = h('div', { class: 'cde-assets-detail' },
    h('div', { class: 'cde-assets-head' },
      h('h2', { text: a.path.slice(a.path.lastIndexOf('/') + 1) }),
      h('span', { class: 'cde-badge', text: a.kind }),
      h('span', { class: 'cde-assets-gap' }),
      copyButton('copy path', a.path),
      h('a', { class: 'cde-btn cde-btn--small', href: assetUrl(a.path), target: '_blank',
        text: 'open' })),
    preview(a, disposers),
    h('h3', { text: 'Facts' }),
    facts,
    h('h3', { text: 'Used by' }),
    usedBy(a, () => alive),
    loreSearch(a),
    h('h3', { text: 'Board' }),
    boardPanel(`asset:${a.path}`),
  );
  return {
    el,
    dispose: () => {
      alive = false;
      for (const d of disposers.splice(0)) d();
    },
  };
}
