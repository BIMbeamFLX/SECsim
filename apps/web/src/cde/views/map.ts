/**
 * CDE view 'map': the baked worlds as a 2D map. Route '#/map/<world>/<placeNr?>'.
 * Relief, landcover, roads, buildings, water, collage patches and links, places, NPCs, story
 * and board counts. Drag pans, wheel and double click zoom, click selects a place or an NPC.
 */
import './map.css';
import { getIndex } from '../api';
import { clear, fmtInt, h } from '../dom';
import { go, href } from '../router';
import { loadGame, people, type Person } from '../sources';
import { buildStory, refHref, type Story, type StoryUnit } from '../story';
import { boardBadge, boardPanel } from '../widgets';
import { coverAt, heightAt, loadWorld, type Place, type WorldData } from './map-data';
import {
  COLORS, LAYER_NAMES, buildCover, buildRelief, drawMap, type Layers, type Marker, type View,
} from './map-draw';

/** Origin of the bay frame; absolute NPC x/z are valid in worlds that share it. */
const BAY_ORIGIN = { lon: -16.915, lat: 32.657 };
const MAX_SCALE = 24;

const layers: Layers = {
  relief: true, landcover: false, roads: true, buildings: true, water: true, patches: true,
  links: true, places: true, npcs: true, story: true, board: true,
};
const views = new Map<string, View>();
let worldName = 'world';
type Selection = { kind: 'place'; nr: number } | { kind: 'npc'; id: string } | null;
let selected: Selection = null;
/** Last route '<world>/<nr>' applied; a re-render with the same route keeps the selection. */
let lastRoute: string | null = null;
/** Route set by a click on the canvas: select it, but do not move the map. */
let noCentre: string | null = null;
let lastDrawMs = 0;
/** Scroll positions of the panes, restored after a re-render. */
const scrolls = { world: '', side: 0, places: 0, npcs: 0, detail: 0, detailKey: '' };
/** A drag still running when a re-render replaced the canvas; the new canvas takes it over. */
let carryDrag: { x: number; y: number; cx: number; cz: number } | null = null;

const nrOf = (s: Selection) => (s?.kind === 'place' ? s.nr : null);
const idOf = (s: Selection) => (s?.kind === 'npc' ? s.id : null);

/** An NPC as it stands in one world. */
interface NpcSpot {
  person: Person;
  x: number;
  z: number;
  placeNr: number | null;
  approx: boolean;
}

const LAYER_LABEL: Record<keyof Layers, string> = {
  relief: 'relief', landcover: 'landcover', roads: 'roads', buildings: 'buildings',
  water: 'water', patches: 'patches', links: 'links', places: 'places',
  npcs: 'npcs', story: 'story count', board: 'board count',
};

function css(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function swatch(color: string, dashed = false): HTMLElement {
  return h('span', {
    class: dashed ? 'cde-map-swatch cde-map-swatch--dashed' : 'cde-map-swatch',
    style: dashed ? `border-color: ${color}` : `background: ${color}`,
  });
}

function rgb(c: readonly number[]): string {
  return `rgb(${c.join(' ')})`;
}

function npcSpots(world: WorldData, persons: Person[]): NpcSpot[] {
  const out: NpcSpot[] = [];
  const sameFrame = !!world.origin && Math.abs(world.origin.lon - BAY_ORIGIN.lon) < 1e-6
    && Math.abs(world.origin.lat - BAY_ORIGIN.lat) < 1e-6;
  const [x0, z0, x1, z1] = world.extent;
  for (const person of persons) {
    const def = person.def;
    if (!def) continue;
    if (def.placeNr !== undefined) {
      const place = world.places.find((p) => p.nr === def.placeNr);
      if (!place) continue;
      out.push({
        person, placeNr: place.nr, approx: true,
        x: place.x + (def.offsetX ?? 0), z: place.z + (def.offsetZ ?? 0),
      });
    } else if (def.x !== undefined && def.z !== undefined && sameFrame) {
      const x = def.x + (def.offsetX ?? 0);
      const z = def.z + (def.offsetZ ?? 0);
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
        out.push({ person, x, z, placeNr: null, approx: false });
      }
    }
  }
  return out;
}

function fit(world: WorldData, w: number, hgt: number): View {
  const [x0, z0, x1, z1] = world.extent;
  const scale = Math.min(w / (x1 - x0), hgt / (z1 - z0)) * 0.95;
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, scale: scale > 0 ? scale : 0.1 };
}

function fmt(n: number | null, digits = 1, unit = ''): string {
  return n === null ? '—' : `${n.toFixed(digits)}${unit}`;
}

function copyButton(text: string): HTMLElement {
  const btn = h('button', {
    class: 'cde-btn cde-btn--small', type: 'button', text: 'copy', title: `Copy ${text}`,
  });
  btn.addEventListener('click', () => {
    const done = (msg: string) => {
      btn.textContent = msg;
      setTimeout(() => (btn.textContent = 'copy'), 900);
    };
    if (!navigator.clipboard) return done('n/a');
    navigator.clipboard.writeText(text).then(() => done('copied'), () => done('failed'));
  });
  return btn;
}

function row(label: string, ...value: (string | Node)[]): HTMLElement {
  return h('tr', null, h('th', { text: label }), h('td', null, ...value));
}

function unitLinks(units: StoryUnit[], world: string): HTMLElement {
  if (units.length === 0) return h('p', { class: 'cde-muted', text: 'None.' });
  return h('ul', { class: 'cde-map-links' }, units.map((u) => {
    const link = refHref(u.ref, world);
    return h('li', null,
      h('span', { class: 'cde-badge', text: u.group }), ' ',
      link ? h('a', { href: link, text: u.title || u.ref }) : h('span', { text: u.title }),
      h('span', { class: 'cde-muted', text: ` ${u.ref}` }));
  }));
}

/** Render the map view into `root`. */
export function render(root: HTMLElement, args: string[]): () => void {
  const index = getIndex();
  const worlds = index.worlds.length > 0 ? index.worlds : ['world'];
  if (args[0] && worlds.includes(args[0])) worldName = args[0];
  else if (!worlds.includes(worldName)) worldName = worlds[0];
  const name = worldName;
  const routeNr = args[1] !== undefined && /^\d+$/.test(args[1]) ? Number(args[1]) : null;

  let disposed = false;
  let world: WorldData | null = null;
  let pendingCentre: [number, number] | null = null;
  let persons: Person[] = [];
  let spots: NpcSpot[] = [];
  let story: Story | null = null;
  let frame = 0;
  let dpr = window.devicePixelRatio || 1;
  let size = { w: 0, h: 0 };

  // ------------------------------------------------------------------ DOM skeleton
  const select = h('select', { class: 'cde-input', title: 'World' },
    worlds.map((w) => h('option', { value: w, text: w, selected: w === name })));
  select.addEventListener('change', () => go(`map/${encodeURIComponent(select.value)}`));
  const layerBox = h('div', { class: 'cde-map-layers' });
  const placeList = h('div', { class: 'cde-map-list' });
  const npcList = h('div', { class: 'cde-map-list' });
  const legend = h('div', { class: 'cde-map-legend' });
  const listPane = h('aside', { class: 'cde-split-list cde-map-side' },
    h('div', { class: 'cde-toolbar' }, h('span', { class: 'cde-copper', text: 'world' }), select),
    h('div', { class: 'cde-panel__title', text: './layers $' }),
    layerBox,
    h('div', { class: 'cde-panel__title', text: './places $' }),
    placeList,
    h('div', { class: 'cde-panel__title', text: './npcs $' }),
    npcList,
    h('div', { class: 'cde-panel__title', text: './legend $' }),
    legend);

  const canvas = h('canvas', { class: 'cde-map-canvas' });
  const readout = h('div', { class: 'cde-map-readout cde-mono', text: 'loading world …' });
  const zoomBy = (f: number) => {
    const v = views.get(name);
    if (!v) return;
    v.scale = clampScale(v.scale * f);
    schedule();
  };
  const controls = h('div', { class: 'cde-map-controls' },
    h('button', {
      class: 'cde-btn cde-btn--small', type: 'button', text: 'fit', title: 'Fit the world',
      onclick: () => {
        if (world) views.set(name, fit(world, size.w, size.h));
        schedule();
      },
    }),
    h('button', {
      class: 'cde-btn cde-btn--small', type: 'button', text: '+', title: 'Zoom in',
      onclick: () => zoomBy(2),
    }),
    h('button', {
      class: 'cde-btn cde-btn--small', type: 'button', text: '−', title: 'Zoom out',
      onclick: () => zoomBy(0.5),
    }));
  const stage = h('div', { class: 'cde-map-stage' }, canvas, controls, readout);
  const detail = h('aside', { class: 'cde-map-detail' });
  const main = h('div', { class: 'cde-split-detail cde-map-main' }, stage, detail);
  root.append(h('div', { class: 'cde-split cde-map' }, listPane, main));
  const ctx = canvas.getContext('2d');

  // ------------------------------------------------------------------ helpers
  function fitScale(): number {
    return world ? fit(world, size.w || 800, size.h || 600).scale : 0.1;
  }

  function clampScale(s: number): number {
    return Math.min(MAX_SCALE, Math.max(fitScale() * 0.4, s));
  }

  function view(): View {
    let v = views.get(name);
    if (!v && world && size.w > 0) {
      v = fit(world, size.w, size.h);
      views.set(name, v);
    }
    if (v && pendingCentre && size.w > 0) {
      [v.cx, v.cz] = pendingCentre;
      pendingCentre = null;
    }
    return v ?? { cx: 0, cz: 0, scale: 0.1 };
  }

  function toWorld(sx: number, sy: number): [number, number] {
    const v = view();
    return [v.cx + (sx - size.w / 2) / v.scale, v.cz + (sy - size.h / 2) / v.scale];
  }

  function storyAt(nr: number): StoryUnit[] {
    return story?.byPlace.get(nr) ?? [];
  }

  function boardOpen(ref: string): number {
    return index.board.filter((it) => it.ref === ref && it.status === 'open').length;
  }

  function markers(): Marker[] {
    if (!world) return [];
    const out: Marker[] = [];
    if (layers.places) {
      for (const p of world.places) {
        out.push({
          kind: 'place', key: `place:${p.nr}`, x: p.x, z: p.z, nr: p.nr, label: p.name,
          story: layers.story ? storyAt(p.nr).length : 0,
          board: layers.board ? boardOpen(`place:${p.nr}`) : 0,
          selected: selected?.kind === 'place' && selected.nr === p.nr,
        });
      }
    }
    if (layers.npcs) {
      for (const s of spots) {
        out.push({
          kind: 'npc', key: `npc:${s.person.id}`, x: s.x, z: s.z, label: s.person.name,
          selected: selected?.kind === 'npc' && selected.id === s.person.id,
        });
      }
    }
    return out;
  }

  function hit(sx: number, sy: number): Marker | null {
    const v = view();
    let best: Marker | null = null;
    let bestD = Infinity;
    for (const m of markers()) {
      const x = (m.x - v.cx) * v.scale + size.w / 2;
      const y = (m.z - v.cz) * v.scale + size.h / 2;
      const r = m.kind === 'place' ? 11 : 7;
      const d = Math.hypot(x - sx, y - sy);
      // Places win over NPCs standing on them.
      const score = d - (m.kind === 'place' ? 4 : 0);
      if (d <= r && score < bestD) {
        best = m;
        bestD = score;
      }
    }
    return best;
  }

  function draw(): void {
    frame = 0;
    if (disposed || !ctx || !world || size.w === 0) return;
    if (layers.relief && world.relief === undefined) world.relief = buildRelief(world);
    if (layers.landcover && world.cover === undefined) world.cover = buildCover(world);
    const t0 = performance.now();
    drawMap(ctx, world, view(), layers, markers(), { w: size.w, h: size.h, dpr });
    lastDrawMs = performance.now() - t0;
    canvas.dataset.drawMs = lastDrawMs.toFixed(1);
  }

  function schedule(): void {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  }

  function centreOn(x: number, z: number, minScale = 0): void {
    const v = view();
    v.cx = x;
    v.cz = z;
    if (minScale) v.scale = clampScale(Math.max(v.scale, minScale));
    schedule();
  }

  // ------------------------------------------------------------------ side panes
  function renderLayers(): void {
    const w = world;
    const counts: Record<keyof Layers, string> = {
      relief: w?.grid ? `${w.grid.cols}×${w.grid.rows}` : '',
      landcover: w?.landcover ? `${Object.keys(w.classes).length} cl` : '',
      roads: !w ? '' : w.collage ? fmtInt((w.local?.count ?? 0) + (w.trails?.count ?? 0))
        : fmtInt(w.roadCount),
      buildings: w?.buildings ? fmtInt(w.buildings.count) : '',
      water: w?.water ? fmtInt(w.water.count) : '',
      patches: w?.patches ? fmtInt(w.patches.length) : '',
      links: w?.links ? `${w.links.links} / ${w.links.tunnels}t` : '',
      places: w ? fmtInt(w.places.length) : '',
      npcs: fmtInt(spots.length),
      story: story && w ? fmtInt(w.places.reduce((n, p) => n + storyAt(p.nr).length, 0)) : '…',
      board: w ? fmtInt(w.places.reduce((n, p) => n + boardOpen(`place:${p.nr}`), 0)) : '',
    };
    const has: Record<keyof Layers, boolean> = {
      relief: !!w?.height, landcover: !!w?.landcover, roads: !!(w?.roads || w?.local),
      buildings: !!w?.buildings, water: !!w?.water, patches: !!w?.patches, links: !!w?.links,
      places: !!w && w.places.length > 0, npcs: true, story: true, board: true,
    };
    const names = LAYER_NAMES.filter((k) => !w || has[k]);
    layerBox.replaceChildren(...names.map((k) => {
      const box = h('input', { type: 'checkbox', checked: layers[k] });
      box.addEventListener('change', () => {
        layers[k] = box.checked;
        box.blur();
        if (k === 'landcover') renderLegend();
        schedule();
      });
      return h('label', { class: 'cde-map-layer' }, box, h('span', { text: LAYER_LABEL[k] }),
        h('span', { class: 'cde-muted cde-map-count', text: counts[k] }));
    }));
  }

  function renderPlaces(): void {
    if (!world) return;
    if (world.places.length === 0) {
      placeList.replaceChildren(h('p', { class: 'cde-muted', text: 'No places in this world.' }));
      return;
    }
    placeList.replaceChildren(...world.places.map((p) => {
      const sel = selected?.kind === 'place' && selected.nr === p.nr;
      const n = storyAt(p.nr).length;
      return h('a', {
        class: sel ? 'cde-list-item is-selected' : 'cde-list-item',
        href: href('map', name, String(p.nr)),
        onclick: (e: MouseEvent) => {
          e.preventDefault();
          centreOn(p.x, p.z, fitScale() * 4);
          go(`map/${encodeURIComponent(name)}/${p.nr}`);
        },
      },
      h('span', { class: 'cde-accent cde-map-nr', text: String(p.nr).padStart(2, '0') }),
      h('span', { class: 'cde-map-name', text: p.name }),
      n ? h('span', { class: 'cde-copper', text: String(n), title: `${n} story units` }) : '',
      boardBadge(`place:${p.nr}`) ?? '');
    }));
  }

  function renderNpcs(): void {
    if (spots.length === 0) {
      npcList.replaceChildren(h('p', { class: 'cde-muted', text: 'No NPCs stand here.' }));
      return;
    }
    npcList.replaceChildren(...spots.map((s) => {
      const sel = selected?.kind === 'npc' && selected.id === s.person.id;
      return h('a', {
        class: sel ? 'cde-list-item is-selected' : 'cde-list-item',
        href: href('npcs', s.person.id),
        onclick: (e: MouseEvent) => {
          e.preventDefault();
          selectNpc(s.person.id);
          centreOn(s.x, s.z, fitScale() * 8);
        },
      },
      h('span', { class: 'cde-map-npc-dot' }),
      h('span', { class: 'cde-map-name', text: s.person.name }),
      h('span', { class: 'cde-muted', text: s.placeNr !== null ? `@${s.placeNr}` : 'x/z' }));
    }));
  }

  function renderLegend(): void {
    if (!world) return;
    const w = world;
    const items: HTMLElement[] = [];
    const item = (sw: HTMLElement, text: string) =>
      items.push(h('div', { class: 'cde-map-legend-item' }, sw, h('span', { text })));
    item(swatch(rgb(COLORS.seaShallow)), 'sea (darker = deeper)');
    item(h('span', { class: 'cde-map-swatch cde-map-swatch--ramp' }), 'height 0 → 2000 m');
    if (layers.landcover) {
      for (const [id, cls] of Object.entries(w.classes)) {
        const c = COLORS.cover[cls];
        if (c) item(swatch(rgb(c)), `${id} ${cls}`);
      }
    }
    if (!w.collage) {
      item(swatch(COLORS.road.major), 'major road · secondary · minor');
      item(swatch(COLORS.road.path), 'paths (from zoom 0.6 px/m)');
      item(h('span', { class: 'cde-map-swatch cde-map-swatch--bridge' }), 'bridge');
      item(swatch(COLORS.tunnel, true), 'tunnel');
      item(swatch(COLORS.building), 'buildings');
      item(swatch(COLORS.water), 'water areas, pools');
      item(swatch(COLORS.waterway, true), 'streams (ribeiras)');
      item(swatch(COLORS.pier), 'piers, breakwaters');
    } else {
      item(swatch(COLORS.road.major), 'link (ring, spur, real, mountain)');
      item(h('span', { class: 'cde-map-swatch cde-map-swatch--bridge' }), 'viaduct');
      item(swatch(COLORS.tunnel, true), 'tunnel · gallery dotted');
      item(swatch(COLORS.road.secondary), 'local roads (OSM, moved; by rank, tunnels dashed)');
      item(swatch(COLORS.trail, true), 'trails (PR1)');
      item(swatch(COLORS.cable, true), 'cable car');
      item(swatch(css('--ui-copper')), 'patch core · rim dashed · station ■');
    }
    item(h('span', { class: 'cde-map-swatch cde-map-swatch--place' }), 'place (nr)');
    item(swatch(css('--ui-copper')), 'story units there');
    item(swatch(css('--ui-orange')), 'open board items');
    item(h('span', { class: 'cde-map-npc-dot' }),
      'NPC; at a place approximate (the game snaps to the arrival point)');
    const sources = w.sources.map((s) => h('li', null,
      s.url ? h('a', { href: s.url, target: '_blank', rel: 'noreferrer', text: s.name })
        : h('span', { text: s.name }),
      s.license ? h('span', { class: 'cde-muted', text: ` · ${s.license}` }) : '',
      s.attribution ? h('div', { class: 'cde-muted cde-map-attr', text: s.attribution }) : ''));
    legend.replaceChildren(...items,
      h('div', { class: 'cde-copper cde-map-legend-head', text: 'sources (meta.json)' }),
      sources.length ? h('ul', { class: 'cde-map-sources' }, sources)
        : h('p', { class: 'cde-muted', text: 'meta.json names no sources.' }),
      w.missing.length
        ? h('p', { class: 'cde-warn', text: `missing: ${w.missing.join(', ')}` }) : '');
  }

  function placeDetail(p: Place): HTMLElement[] {
    const units = storyAt(p.nr);
    const here = spots.filter((s) => s.placeNr === p.nr);
    const patch = world?.patches?.find((q) => q.name === p.patch || q.places.includes(p.nr));
    const call = `__secsim.teleport(${p.nr})`;
    return [
      h('h2', null, h('span', { class: 'cde-accent', text: `#${p.nr} ` }), p.name),
      h('table', { class: 'cde-table cde-map-facts' }, h('tbody', null,
        p.purpose ? row('purpose', h('span', { class: 'cde-prose', text: p.purpose })) : '',
        patch ? row('patch', `${patch.name} (${patch.kind})`) : '',
        row('lat/lon', p.lat !== null && p.lon !== null
          ? `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}` : '—'),
        row('x/z', `${p.x.toFixed(1)}, ${p.z.toFixed(1)} m`),
        row('ground', fmt(p.ground, 1, ' m')),
        row('verified', p.verified
          ? h('span', { class: p.verified === 'no' ? 'cde-warn' : 'cde-ok', text: p.verified })
          : h('span', { class: 'cde-muted', text: 'not recorded' })),
        row('debug', h('code', { class: 'cde-mono', text: call }), ' ', copyButton(call)))),
      h('h3', { text: `story units (${units.length})` }),
      story ? unitLinks(units, name) : h('p', { class: 'cde-muted', text: 'Loading story …' }),
      h('h3', { text: `npcs here (${here.length})` }),
      here.length
        ? h('ul', { class: 'cde-map-links' }, here.map((s) => h('li', null,
          h('a', { href: href('npcs', s.person.id), text: s.person.name }),
          h('span', { class: 'cde-muted', text: ` ${s.person.id}` }))))
        : h('p', { class: 'cde-muted', text: 'None.' }),
      h('h3', { text: 'board' }),
      boardPanel(`place:${p.nr}`),
    ];
  }

  function npcDetail(s: NpcSpot): HTMLElement[] {
    const p = s.person;
    const speaks = story?.byPerson.get(p.id) ?? [];
    const place = s.placeNr !== null ? world?.places.find((q) => q.nr === s.placeNr) : null;
    return [
      h('h2', null, h('span', { class: 'cde-map-npc-dot' }), ` ${p.name}`),
      h('table', { class: 'cde-table cde-map-facts' }, h('tbody', null,
        row('id', h('a', { href: href('npcs', p.id), text: p.id })),
        row('stands', place
          ? h('a', {
            href: href('map', name, String(place.nr)), text: `#${place.nr} ${place.name}`,
          })
          : 'absolute x/z'),
        row('x/z', `${s.x.toFixed(1)}, ${s.z.toFixed(1)} m${s.approx ? ' (approx.)' : ''}`),
        row('ground', fmt(world ? heightAt(world, s.x, s.z) : null, 1, ' m')),
        row('lines', String(p.def?.lines.length ?? 0)),
        row('model', h('span', { class: 'cde-mono', text: p.modelPath })),
        row('consent', p.consent))),
      h('h3', { text: `speaks in (${speaks.length})` }),
      story ? unitLinks(speaks, name) : h('p', { class: 'cde-muted', text: 'Loading story …' }),
      h('h3', { text: 'board' }),
      boardPanel(`npc:${p.id}`),
    ];
  }

  function renderDetail(): void {
    if (!world) return;
    let body: HTMLElement[] | null = null;
    if (selected?.kind === 'place') {
      const nr = selected.nr;
      const p = world.places.find((q) => q.nr === nr);
      if (p) body = placeDetail(p);
    } else if (selected?.kind === 'npc') {
      const id = selected.id;
      const s = spots.find((q) => q.person.id === id);
      if (s) body = npcDetail(s);
    }
    detail.replaceChildren(h('div', { class: 'cde-panel__title', text: selected
      ? `~/secsim/map/${name}/${selected.kind === 'place' ? selected.nr : selected.id} $`
      : `~/secsim/map/${name} $` }),
    ...(body ?? [h('p', {
      class: 'cde-muted cde-prose',
      text: 'Click a place or an NPC on the map or in the list.',
    })]));
  }

  function refreshAll(): void {
    renderLayers();
    renderPlaces();
    renderNpcs();
    renderLegend();
    renderDetail();
    schedule();
  }

  function selectNpc(id: string): void {
    selected = { kind: 'npc', id };
    renderNpcs();
    renderPlaces();
    renderDetail();
    schedule();
  }

  // ------------------------------------------------------------------ interaction
  let drag: { id: number; x: number; y: number; cx: number; cz: number; moved: boolean } | null =
    null;
  const local = (e: MouseEvent): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const v = view();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: v.cx, cz: v.cz, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const [sx, sy] = local(e);
    if (!drag && carryDrag && (e.buttons & 1)) {
      drag = { id: e.pointerId, ...carryDrag, moved: true };
      canvas.setPointerCapture(e.pointerId);
    }
    carryDrag = null;
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 3) drag.moved = true;
      if (drag.moved) {
        const v = view();
        v.cx = drag.cx - dx / v.scale;
        v.cz = drag.cz - dy / v.scale;
        canvas.classList.add('is-dragging');
        schedule();
      }
    }
    if (!world) return;
    const [x, z] = toWorld(sx, sy);
    const hgt = heightAt(world, x, z);
    const cover = coverAt(world, x, z);
    readout.textContent = `x ${x.toFixed(0)}  z ${z.toFixed(0)}  h ${fmt(hgt, 1, ' m')}  `
      + `${cover ?? '—'}  ·  ${view().scale.toFixed(3)} px/m  ·  draw ${lastDrawMs.toFixed(1)} ms`;
    canvas.style.cursor = drag?.moved ? 'grabbing' : hit(sx, sy) ? 'pointer' : 'grab';
  });
  const end = (e: PointerEvent) => {
    carryDrag = null;
    if (!drag || drag.id !== e.pointerId) return;
    const click = !drag.moved;
    drag = null;
    canvas.classList.remove('is-dragging');
    if (!click) return;
    const [sx, sy] = local(e);
    const m = hit(sx, sy);
    if (!m) return;
    if (m.kind === 'place') {
      noCentre = `${name}/${m.nr}`;
      go(`map/${encodeURIComponent(name)}/${m.nr}`);
    } else selectNpc(m.key.slice('npc:'.length));
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', (e) => {
    if (drag?.id === e.pointerId) drag = null;
    carryDrag = null;
  });
  const zoomAt = (sx: number, sy: number, f: number) => {
    const v = view();
    const [wx, wz] = toWorld(sx, sy);
    v.scale = clampScale(v.scale * f);
    v.cx = wx - (sx - size.w / 2) / v.scale;
    v.cz = wz - (sy - size.h / 2) / v.scale;
    schedule();
  };
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [sx, sy] = local(e);
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    zoomAt(sx, sy, Math.exp(-e.deltaY * unit * 0.0015));
  }, { passive: false });
  canvas.addEventListener('dblclick', (e) => {
    e.preventDefault();
    const [sx, sy] = local(e);
    zoomAt(sx, sy, 2);
  });

  const resize = () => {
    const r = stage.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    size = { w: Math.max(0, Math.floor(r.width)), h: Math.max(0, Math.floor(r.height)) };
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    canvas.style.width = `${size.w}px`;
    canvas.style.height = `${size.h}px`;
    schedule();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(stage);

  // ------------------------------------------------------------------ data
  detail.replaceChildren(h('p', { class: 'cde-muted', text: `Loading ${name} …` }));
  Promise.all([loadWorld(name), loadGame()]).then(([w, g]) => {
    if (disposed) return;
    world = w;
    persons = people(g, index);
    spots = npcSpots(w, persons);
    // A new route decides the selection; the same route again (an index change) keeps it.
    const routeKey = `${name}/${routeNr ?? ''}`;
    if (routeKey !== lastRoute) {
      const p = w.places.find((q) => q.nr === routeNr);
      if (p) {
        selected = { kind: 'place', nr: p.nr };
        if (routeKey !== noCentre) pendingCentre = [p.x, p.z];
      } else if (selected?.kind === 'place') {
        selected = null;
      }
    }
    lastRoute = routeKey;
    noCentre = null;
    if (selected?.kind === 'place' && !w.places.some((p) => p.nr === nrOf(selected))) {
      selected = null;
    } else if (selected?.kind === 'npc' && !spots.some((s) => s.person.id === idOf(selected))) {
      selected = null;
    }
    readout.textContent = 'move the mouse over the map';
    refreshAll();
    restoreScroll();
    buildStory(g, index, persons).then((s) => {
      if (disposed) return;
      story = s;
      refreshAll();
    }, (error: unknown) => console.error('cde map: story failed', error));
  }, (error: unknown) => {
    if (disposed) return;
    console.error('cde map: world failed', error);
    detail.replaceChildren(h('div', { class: 'cde-card cde-error', text: String(error) }));
  });

  function selKey(): string {
    return `${name}/${selected?.kind ?? ''}/${nrOf(selected) ?? idOf(selected) ?? ''}`;
  }

  function restoreScroll(): void {
    if (scrolls.world !== name) return;
    listPane.scrollTop = scrolls.side;
    placeList.scrollTop = scrolls.places;
    npcList.scrollTop = scrolls.npcs;
    detail.scrollTop = scrolls.detailKey === selKey() ? scrolls.detail : 0;
  }

  return () => {
    if (world) {
      Object.assign(scrolls, {
        world: name, side: listPane.scrollTop, places: placeList.scrollTop, npcs: npcList.scrollTop,
        detail: detail.scrollTop, detailKey: selKey(),
      });
    }
    if (drag?.moved) carryDrag = { x: drag.x, y: drag.y, cx: drag.cx, cz: drag.cz };
    disposed = true;
    observer.disconnect();
    if (frame) cancelAnimationFrame(frame);
    clear(root);
  };
}
