import { type Art2dKey, cssUrl, withArt2d } from '../art2d';
import type { WorldData } from '../world/format';
import { iconImage, type IconPaint, loadIconImages } from './iconCanvas';
import type { IconName } from './icons';
import { MAP_MARK_ICONS } from './iconSlots';

/** The map frame (`b3-map-frame`): chart-paper edge and brass corners, transparent inside. */
export const MAP_FRAME_ART = 'ui-map-frame' satisfies Art2dKey;

/** The marks drawn into the map canvas, in the map's own colours and sizes (canvas pixels). */
export const MAP_MARKS = {
  place: { icon: MAP_MARK_ICONS.place, paint: { colour: '#272620', fill: '#f4ecdb' }, px: 24 },
  you: { icon: MAP_MARK_ICONS.you, paint: { colour: '#ff812c', stroke: 2.6 }, px: 30 },
  compass: { icon: MAP_MARK_ICONS.compass, paint: { colour: '#f4ecdb' }, px: 58 },
} as const satisfies Record<string, { icon: IconName; paint: IconPaint; px: number }>;

/**
 * The caption under the map. It names the player's mark as drawn: the orange crosshair, or the
 * orange dot while the crosshair has not decoded.
 */
export function mapCaption(cross: boolean, place: string | undefined): string {
  return `↑ North · Orange ${cross ? 'cross' : 'dot'}: you · ${place ?? 'My location'}`;
}

/** Where the compass rose stands: top right, inside the frame's border. */
const COMPASS_AT = { x: 600 - 52 - 58, y: 52 };

/**
 * A north-up map drawn from the same terrain grid and road lines as the island. It has no name,
 * only UI (Felix, 2026-11-29): the map app Mapsky pitches (src/talks) is another one.
 */
export function createPhoneMap(world: WorldData, position: () => { x: number; z: number }) {
  const page = document.createElement('section');
  page.className = 'menu-page phone-map';
  const centre = document.createElement('select');
  centre.setAttribute('aria-label', 'Centre map on');
  centre.add(new Option('My location', ''));
  for (const place of world.locations) centre.add(new Option(place.name, String(place.nr)));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 600;
  canvas.setAttribute('role', 'img');
  const scale = document.createElement('select');
  scale.setAttribute('aria-label', 'Map width');
  for (const metres of [500, 1500, 5000, 20000]) {
    scale.add(new Option(metres < 1000 ? '500 m' : `${metres / 1000} km`, String(metres)));
  }
  scale.value = '1500';
  const caption = document.createElement('p');
  const controls = document.createElement('div');
  controls.append(centre, scale);
  // The painted frame lies over the canvas once it loads (menu.css); the map shows through.
  const framed = document.createElement('div');
  framed.className = 'phone-map-frame';
  framed.append(canvas);
  page.append(controls, framed, caption);
  void withArt2d(MAP_FRAME_ART, (url) => {
    framed.style.setProperty('--map-frame', cssUrl(url));
    framed.classList.add('has-frame');
  });
  const marks = Object.values(MAP_MARKS).map((mark) => [mark.icon, mark.paint] as const);
  /** The marks decode once; the map redraws with them if it shows. */
  let drawn = false;
  loadIconImages(marks, () => {
    if (drawn && page.isConnected) draw();
  });
  const mark = (ctx: CanvasRenderingContext2D, key: keyof typeof MAP_MARKS, x: number, y: number): boolean => {
    const { icon, paint, px } = MAP_MARKS[key];
    const image = iconImage(icon, paint);
    if (!image) return false;
    ctx.drawImage(image, x, y, px, px);
    return true;
  };
  function draw(): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawn = true;
    const player = position();
    const place = world.locations.find((p) => String(p.nr) === centre.value);
    const focus = place ?? player;
    const span = Number(scale.value);
    const k = canvas.width / span;
    const x = (v: number) => 300 + (v - focus.x) * k;
    const y = (v: number) => 300 + (v - focus.z) * k;
    const { grid, size_m } = world.meta;
    ctx.fillStyle = '#153946';
    ctx.fillRect(0, 0, 600, 600);
    const palette = ['#474b40', '#153946', '#625c52', '#385349', '#52604a',
      '#596448', '#827357', '#555750', '#495944'];
    const col = Math.max(0, Math.floor((focus.x - span / 2 + size_m.x / 2) / grid.cell_x_m));
    const row = Math.max(0, Math.floor((focus.z - span / 2 + size_m.z / 2) / grid.cell_z_m));
    for (let r = row; r < grid.rows; r++) {
      const top = y(r * grid.cell_z_m - size_m.z / 2);
      if (top > 600) break;
      for (let c = col; c < grid.cols; c++) {
        const left = x(c * grid.cell_x_m - size_m.x / 2);
        if (left > 600) break;
        ctx.fillStyle = palette[world.landcover[r * grid.cols + c]] ?? palette[0];
        ctx.fillRect(left, top, grid.cell_x_m * k + 1, grid.cell_z_m * k + 1);
      }
    }
    ctx.beginPath();
    for (const road of world.roads) {
      road.points.forEach(([east, south], i) => {
        if (i === 0) ctx.moveTo(x(east), y(south));
        else ctx.lineTo(x(east), y(south));
      });
    }
    ctx.strokeStyle = '#ccbda6';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.font = 'bold 16px sans-serif';
    for (const p of world.locations) {
      const px = x(p.x), py = y(p.z);
      if (px < 0 || py < 0 || px > 600 || py > 600) continue;
      // The pin's tip on the place; the old square while the pin decodes.
      const pin = MAP_MARKS.place.px;
      if (!mark(ctx, 'place', px - pin / 2, py - pin + 2)) {
        ctx.fillStyle = '#efb36b';
        ctx.fillRect(px - 3, py - 3, 6, 6);
      }
      ctx.fillStyle = '#efb36b';
      ctx.strokeStyle = '#272620';
      ctx.lineWidth = 3;
      ctx.strokeText(p.name, px + 6, py - 4);
      ctx.fillText(p.name, px + 6, py - 4);
    }
    const you = MAP_MARKS.you.px;
    // A dark disc under the crosshair keeps it readable on any ground; the dot until it decodes.
    ctx.beginPath();
    ctx.arc(x(player.x), y(player.z), you * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20, 22, 26, 0.55)';
    ctx.fill();
    const cross = mark(ctx, 'you', x(player.x) - you / 2, y(player.z) - you / 2);
    if (!cross) {
      ctx.beginPath();
      ctx.arc(x(player.x), y(player.z), 7, 0, Math.PI * 2);
      ctx.fillStyle = '#ff812c';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // North is up: the rose stands in the corner, without letters (the caption says North).
    mark(ctx, 'compass', COMPASS_AT.x, COMPASS_AT.y);
    caption.textContent = mapCaption(cross, place?.name);
    canvas.setAttribute('aria-label', caption.textContent);
  }
  centre.onchange = scale.onchange = draw;
  return { page, refresh: () => { centre.value = ''; draw(); } };
}
