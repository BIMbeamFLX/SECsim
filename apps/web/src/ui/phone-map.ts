import type { WorldData } from '../world/format';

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
  page.append(controls, canvas, caption);
  function draw(): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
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
      ctx.fillStyle = '#efb36b';
      ctx.fillRect(px - 3, py - 3, 6, 6);
      ctx.strokeStyle = '#272620';
      ctx.lineWidth = 3;
      ctx.strokeText(p.name, px + 6, py - 4);
      ctx.fillText(p.name, px + 6, py - 4);
    }
    ctx.beginPath();
    ctx.arc(x(player.x), y(player.z), 7, 0, Math.PI * 2);
    ctx.fillStyle = '#ff812c';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    caption.textContent = `↑ North · Orange dot: you · ${place?.name ?? 'My location'}`;
    canvas.setAttribute('aria-label', caption.textContent);
  }
  centre.onchange = scale.onchange = draw;
  return { page, refresh: () => { centre.value = ''; draw(); } };
}
