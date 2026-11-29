/**
 * 'How it fits together' of the structure view: the pipeline from open data to the client and
 * the CDE. Every box and arrow is stated in README.md, docs/DEVELOPMENT.md,
 * apps/web/ARCHITECTURE.md or docs/WORLD-PIPELINE.md (the CDE ones in docs/CDE.md); `src` names
 * where. Boxes are HTML in a grid, arrows an SVG drawn over it after layout.
 */
import type { CdeIndex } from '../api';
import { h } from '../dom';
import { href } from '../router';
import { refHref } from '../story';

const SVG = 'http://www.w3.org/2000/svg';

/** One box. `module` links to its module row, `doc` to a document. */
interface Box {
  id: string;
  col: number;
  label: string;
  sub: string;
  src: string;
  module?: string;
  doc?: string;
}

/** Stages, left to right; the CDE is a row under them (col 4). */
const COLUMNS = ['sources', 'tools', 'generated data', 'client'];

const DEV = 'docs/DEVELOPMENT.md';
const ARCH = 'apps/web/ARCHITECTURE.md';

const BOXES: Box[] = [
  { id: 'osm', col: 0, label: 'OpenStreetMap', sub: 'buildings, roads · Overpass · ODbL',
    src: `${DEV} Getting started; README.md`, doc: 'docs/RESEARCH.md' },
  { id: 'height', col: 0, label: 'Height tiles', sub: 'Terrarium, AWS', src: DEV,
    doc: 'docs/RESEARCH.md' },
  { id: 'cc0', col: 0, label: 'CC0 assets',
    sub: 'Poly Haven, ambientCG · tools/assets/manifest.json',
    src: `${DEV} step 2`, doc: 'docs/ASSETS.md' },
  { id: 'sketchfab', col: 0, label: 'Sketchfab models',
    sub: 'CC BY 4.0, by hand to assets-incoming/sketchfab', src: `${DEV} step 3`,
    doc: 'docs/ASSETS.md' },
  { id: 'own', col: 0, label: 'Cast and roster figures', sub: 'own builds · tools/assets/own.json',
    src: `${DEV} Playing and checking`, doc: 'docs/ASSETS.md' },
  { id: 'bake', col: 1, label: 'tools/bake', sub: 'bay world, backdrop, airport, collage',
    src: `${DEV} step 1`, module: 'tools/bake' },
  { id: 'assets', col: 1, label: 'tools/assets',
    sub: 'fetch, tier sizes, licence in each GLB, credits',
    src: `${DEV} steps 2, 3, 5; README.md What is here`,
    module: 'tools/assets' },
  { id: 'blender', col: 1, label: 'tools/blender', sub: 'props and plants, Blender 5.1',
    src: `${DEV} step 4`, module: 'tools/blender' },
  { id: 'world', col: 2, label: 'public/world*',
    sub: 'world, world-airport, world-collage · meta.json',
    src: `${DEV} step 1; ${ARCH} Asset base`, doc: 'docs/WORLD-FORMAT.md' },
  { id: 'passets', col: 2, label: 'public/assets',
    sub: 'textures, sky, built models, cast, roster', src: `${ARCH} Asset base`,
    doc: 'docs/ASSETS.md' },
  { id: 'models', col: 2, label: 'public/models', sub: 'in git: Gigi, scooter, intro chair',
    src: `${ARCH} Asset base`, doc: ARCH },
  { id: 'base', col: 3, label: 'Asset base', sub: 'src/assets.ts · VITE_ASSET_BASE',
    src: `${ARCH} Asset base`, module: 'apps/web/src' },
  { id: 'layers', col: 3, label: 'World layers', sub: '', src: `${ARCH} Layers`,
    module: 'apps/web/src/world' },
  { id: 'systems', col: 3, label: 'Systems', sub: 'apps/web/src modules', src: ARCH },
  { id: 'repo', col: 4, label: 'Repo text and git', sub: 'docs/**/*.md, CLAUDE.md, git, gh',
    src: 'docs/CDE.md', doc: 'docs/CDE.md' },
  { id: 'cde', col: 4, label: 'CDE index',
    sub: 'scripts/cde.ts: one JSON index of modules, lore, assets, media, docs, board and git'
      + ' → this page and bots',
    src: 'docs/CDE.md', module: 'apps/web/src/cde' },
];

/** Arrows: [from, to, dashed, what it is]. Dashed = the CDE reads it. */
const EDGES: [string, string, boolean, string][] = [
  ['osm', 'bake', false, 'the bake downloads OSM data (Overpass)'],
  ['height', 'bake', false, 'the bake downloads height tiles (Terrarium, AWS)'],
  ['cc0', 'assets', false, 'CC0 assets by tools/assets/manifest.json'],
  ['sketchfab', 'assets', false, 'tools.assets.sketchfab checks size and sha256'],
  ['own', 'assets', false, 'tools.assets.own installs the cast and roster figures'],
  ['cc0', 'blender', false, 'the builds read the Poly Haven sources'],
  ['sketchfab', 'blender', false, 'the builds read the Sketchfab files and credits'],
  ['bake', 'world', false, '--out apps/web/public/world, world-airport, collage'],
  ['assets', 'passets', false, 'downloads, tier copies, licence, credits'],
  ['blender', 'passets', false, 'writes apps/web/public/assets/models/{props,veg}'],
  ['world', 'base', false, 'world/, world-airport/, world-collage/ below the asset base'],
  ['passets', 'base', false, 'assets/ below the asset base'],
  ['models', 'base', false, 'models/ below the asset base'],
  ['base', 'layers', false, 'ctx.assetBaseUrl: every asset path is prefixed with it'],
  ['layers', 'systems', false, 'layers feed the physics world (bridges, table, lamp posts)'],
  ['col:1', 'cde', true, 'index.modules (tools)'],
  ['col:2', 'cde', true, 'index.assets, index.media, index.worlds'],
  ['col:3', 'cde', true, 'index.modules (client), index.lore, index.codeTodos'],
  ['repo', 'cde', true, 'index.docs, index.board, index.openInCanon, index.git'],
];

/** The layer order of world/layers/index.ts as ARCHITECTURE.md states it. */
const LAYERS = [
  'sky', 'terrain', 'backdrop', 'sea', 'harbour', 'buildings', 'landmarks', 'roads',
  'vegetation', 'props', 'crowd', 'traffic', 'markers',
];

/** Modules the systems box leaves out: drawn as their own boxes. */
const NOT_SYSTEMS = new Set(['apps/web/src', 'apps/web/src/world', 'apps/web/src/cde']);

/** Route of a module row in the structure view. */
export function moduleHref(path: string): string {
  return href('structure', 'module', ...path.split('/'));
}

function target(box: Box): string {
  if (box.module) return moduleHref(box.module);
  return box.doc ? refHref(`doc:${box.doc}`) : '';
}

function boxEl(box: Box, index: CdeIndex): HTMLElement {
  const link = target(box);
  const body: (Node | string)[] = [
    h('span', { class: 'cde-structure-box__label', text: box.label }),
  ];
  if (box.sub) body.push(h('span', { class: 'cde-structure-box__sub', text: box.sub }));
  if (box.id === 'layers') {
    body.push(h('ol', { class: 'cde-structure-layers' },
      ...LAYERS.map((name) => h('li', { text: name }))));
  }
  if (box.id === 'systems') {
    const mods = index.modules.filter((m) => m.area === 'client' && !NOT_SYSTEMS.has(m.path));
    body.push(h('span', { class: 'cde-structure-chips' }, ...mods.map((m) => h('a', {
      class: 'cde-structure-chip', href: moduleHref(m.path), title: m.doc,
      text: m.path.slice(m.path.lastIndexOf('/') + 1),
    }))));
  }
  const title = `source: ${box.src}`;
  const cls = `cde-card cde-structure-box cde-structure-box--${box.id}`;
  if (box.id === 'systems' || !link) {
    return h('div', { class: cls, title, dataset: { box: box.id } }, ...body);
  }
  return h('a', { class: cls, href: link, title, dataset: { box: box.id } }, ...body);
}

/** Draw the arrows between the boxes of `grid` into `svg`. */
function drawEdges(grid: HTMLElement, svg: SVGSVGElement): void {
  const frame = grid.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${frame.width} ${frame.height}`);
  svg.setAttribute('width', String(frame.width));
  svg.setAttribute('height', String(frame.height));
  const rect = (id: string) => grid.querySelector(id.startsWith('col:')
    ? `[data-col="${id.slice(4)}"]` : `[data-box="${id}"]`)?.getBoundingClientRect() ?? null;
  const defs = document.createElementNS(SVG, 'defs');
  for (const kind of ['flow', 'read']) {
    const m = document.createElementNS(SVG, 'marker');
    for (const [k, v] of Object.entries({
      id: `cde-structure-arrow-${kind}`, viewBox: '0 0 8 8', refX: '7', refY: '4',
      markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse',
    })) m.setAttribute(k, v);
    const tip = document.createElementNS(SVG, 'path');
    tip.setAttribute('d', 'M0,0 L8,4 L0,8 z');
    tip.setAttribute('class', `cde-structure-tip is-${kind}`);
    m.append(tip);
    defs.append(m);
  }
  const paths: SVGElement[] = [defs];
  for (const [from, to, dashed, what] of EDGES) {
    const a = rect(from);
    const b = rect(to);
    if (!a || !b) continue;
    let d: string;
    if (from.startsWith('col:')) {
      // A whole column read by the CDE row below: straight down from its foot.
      const x = a.left + a.width / 2 - frame.left;
      d = `M${x},${a.bottom - frame.top + 4} L${x},${b.top - frame.top - 2}`;
    } else if (Math.abs(a.left - b.left) < 4) {
      // Down the same column: from the bottom of one box to the top of the next.
      const x = a.left + a.width / 2 - frame.left;
      d = `M${x},${a.bottom - frame.top} L${x},${b.top - frame.top - 2}`;
    } else {
      const x1 = a.right - frame.left;
      const y1 = a.top + a.height / 2 - frame.top;
      const x2 = b.left - frame.left - 2;
      const y2 = b.top + Math.min(b.height / 2, 24) - frame.top;
      const mid = (x1 + x2) / 2;
      d = `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`;
    }
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', dashed ? 'cde-structure-edge is-read' : 'cde-structure-edge');
    path.setAttribute('marker-end', `url(#cde-structure-arrow-${dashed ? 'read' : 'flow'})`);
    const title = document.createElementNS(SVG, 'title');
    title.textContent = `${from} → ${to}: ${what}`;
    path.append(title);
    paths.push(path);
  }
  svg.replaceChildren(...paths);
}

/** The pipeline diagram; returns the element and a dispose function for its observer. */
export function pipelineDiagram(index: CdeIndex): { el: HTMLElement; dispose: () => void } {
  const grid = h('div', { class: 'cde-structure-flow' });
  COLUMNS.forEach((name, col) => {
    grid.append(h('div', { class: 'cde-structure-col', dataset: { col: String(col) } },
      h('span', { class: 'cde-structure-col__title', text: name }),
      ...BOXES.filter((b) => b.col === col).map((b) => boxEl(b, index))));
  });
  grid.append(h('div', { class: 'cde-structure-cderow' },
    h('span', { class: 'cde-structure-col__title', text: 'cde' }),
    ...BOXES.filter((b) => b.col === COLUMNS.length).map((b) => boxEl(b, index))));
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'cde-structure-edges');
  svg.setAttribute('aria-hidden', 'true');
  grid.prepend(svg);
  let frameId = 0;
  const redraw = () => {
    cancelAnimationFrame(frameId);
    frameId = requestAnimationFrame(() => drawEdges(grid, svg));
  };
  const observer = new ResizeObserver(redraw);
  observer.observe(grid);
  redraw();
  const legend = h('p', { class: 'cde-muted cde-structure-legend' },
    'Solid: data flows. Dashed: the CDE reads it. Hover a box for the document that states it; ',
    'click it for its module row or document.');
  return {
    el: h('div', {}, grid, legend),
    dispose: () => {
      observer.disconnect();
      cancelAnimationFrame(frameId);
    },
  };
}
