/**
 * Painted window views, used when the approach scene supplies no live view: rainy apron, cloud
 * tops, the Atlantic with the Desertas and then Madeira (2:1 pan), and the runway after landing.
 * Browser only. Invented shapes, no real airport signage.
 */
import { createRng, fbm2 } from '../../../util/random';
import { type Paint, paint } from '../office/screens';
import type { Plate } from './layout';

function sky(p: Paint, top: string, bottom: string, horizon: number): void {
  const g = p.g.createLinearGradient(0, 0, 0, p.canvas.height * horizon);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  p.g.fillStyle = g;
  p.g.fillRect(0, 0, p.canvas.width, p.canvas.height * horizon);
}

function cloudBank(
  p: Paint,
  y: number,
  height: number,
  seed: number,
  colour: [number, number, number],
  deck = true,
): void {
  const { g, canvas } = p;
  const w = canvas.width;
  const image = g.getImageData(0, Math.floor(y), w, Math.floor(height));
  for (let py = 0; py < image.height; py += 1) {
    for (let px = 0; px < w; px += 1) {
      const n = fbm2(px / 60, (py + y) / 30, { octaves: 5, seed });
      const fall = py / image.height;
      // A deck thickens downwards; a loose band fades out at both edges.
      const body = deck ? fall * 0.5 : Math.sin(Math.PI * fall) * 0.3 - 0.1;
      const a = Math.min(1, Math.max(0, (n - 0.42 + body) * 3));
      const shade = 0.82 + 0.18 * (1 - fall) * n;
      const i = (py * w + px) * 4;
      image.data[i] = image.data[i] * (1 - a) + colour[0] * shade * a;
      image.data[i + 1] = image.data[i + 1] * (1 - a) + colour[1] * shade * a;
      image.data[i + 2] = image.data[i + 2] * (1 - a) + colour[2] * shade * a;
    }
  }
  g.putImageData(image, 0, Math.floor(y));
}

function sea(p: Paint, from: number, deep: string, near: string, seed: number): void {
  const { g, canvas } = p;
  const h = canvas.height;
  const grad = g.createLinearGradient(0, h * from, 0, h);
  grad.addColorStop(0, near);
  grad.addColorStop(1, deep);
  g.fillStyle = grad;
  g.fillRect(0, h * from, canvas.width, h * (1 - from));
  const rng = createRng(seed);
  for (let i = 0; i < 900; i += 1) {
    const y = h * from + (h * (1 - from)) * Math.pow(rng.next(), 1.6);
    const k = (y - h * from) / (h * (1 - from));
    g.fillStyle = `rgba(255,255,255,${0.08 + 0.25 * (1 - k)})`;
    g.fillRect(rng.range(0, canvas.width), y, 2 + 10 * k, 1 + k);
  }
}

/** Steep green island silhouette with a white town on the lower slopes. */
function island(p: Paint, x0: number, x1: number, base: number, peak: number, seed: number,
  town: boolean): void {
  const { g } = p;
  const rng = createRng(seed);
  const w = x1 - x0;
  const top = (x: number): number => {
    const k = (x - x0) / w;
    const ridge = Math.sin(Math.PI * Math.min(1, Math.max(0, k))) ** 0.7;
    return base - (base - peak) * ridge * (0.75 + 0.25 * fbm2(x / 40, 3, { octaves: 4, seed }));
  };
  g.beginPath();
  g.moveTo(x0, base);
  for (let x = x0; x <= x1; x += 4) g.lineTo(x, top(x));
  g.lineTo(x1, base);
  g.closePath();
  const grad = g.createLinearGradient(0, peak, 0, base);
  grad.addColorStop(0, '#4f6b55');
  grad.addColorStop(0.5, '#3f6a3c');
  grad.addColorStop(1, '#5d7a45');
  g.fillStyle = grad;
  g.fill();
  // Ravines: darker streaks running down the slopes.
  g.save();
  g.clip();
  for (let i = 0; i < 18; i += 1) {
    const x = x0 + rng.range(0.1, 0.9) * w;
    const y = top(x);
    g.strokeStyle = `rgba(25,50,30,${rng.range(0.1, 0.22)})`;
    g.lineWidth = rng.range(2, 6);
    g.beginPath();
    g.moveTo(x, y);
    const bend = x + rng.range(-15, 15);
    g.quadraticCurveTo(bend, (y + base) / 2, x + rng.range(-30, 30), y + (base - y) * 0.7);
    g.stroke();
  }
  g.restore();
  // Haze over the high ground.
  const haze = g.createLinearGradient(0, peak, 0, base);
  haze.addColorStop(0, 'rgba(190,210,225,0.5)');
  haze.addColorStop(1, 'rgba(190,210,225,0.1)');
  g.fillStyle = haze;
  g.fill();
  if (!town) return;
  const cx = x0 + w * 0.45;
  for (let i = 0; i < 500; i += 1) {
    const dx = rng.gauss(0, w * 0.12);
    const x = cx + dx;
    const t = top(x);
    const y = base - rng.next() ** 1.8 * (base - t) * 0.55;
    if (y < t + 4) continue;
    const v = 225 + rng.range(-20, 25);
    g.fillStyle = rng.chance(0.25) ? '#b5653f' : `rgb(${v},${v},${v - 8})`;
    g.fillRect(x, y, rng.range(1, 3), rng.range(1, 2));
  }
}

function apron(p: Paint): void {
  const { g, canvas } = p;
  const w = canvas.width;
  const h = canvas.height;
  sky(p, '#7f868c', '#a2a8ad', 0.48);
  const rng = createRng('intro:cabin:apron');
  // Terminal blocks and a tower, all grey and nameless.
  g.fillStyle = '#6f7479';
  g.fillRect(0, h * 0.36, w, h * 0.12);
  for (let i = 0; i < 9; i += 1) {
    g.fillStyle = `rgb(${90 + i * 4},${95 + i * 4},${100 + i * 4})`;
    g.fillRect(rng.range(0, w), h * rng.range(0.3, 0.38), rng.range(60, 180), h * 0.2);
  }
  g.fillStyle = '#5c6166';
  g.fillRect(w * 0.72, h * 0.18, 18, h * 0.3);
  g.fillRect(w * 0.72 - 14, h * 0.17, 46, 20);
  g.fillStyle = '#55595d';
  g.fillRect(0, h * 0.48, w, h * 0.52);
  g.strokeStyle = 'rgba(220,200,90,0.7)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(w * 0.1, h);
  g.quadraticCurveTo(w * 0.4, h * 0.6, w * 1.0, h * 0.55);
  g.stroke();
  for (let i = 0; i < 160; i += 1) {
    g.fillStyle = `rgba(150,160,170,${rng.range(0.05, 0.2)})`;
    g.fillRect(rng.range(0, w), h * rng.range(0.5, 1), rng.range(10, 60), 2);
  }
  // A baggage tug, because there is always a baggage tug.
  g.fillStyle = '#3e4246';
  g.fillRect(w * 0.3, h * 0.6, 50, 22);
  g.fillRect(w * 0.3 + 50, h * 0.6 + 8, 70, 14);
}

function clouds(p: Paint): void {
  sky(p, '#3f7fd1', '#a9cdf0', 0.62);
  p.g.fillStyle = '#e8eef5';
  p.g.fillRect(0, p.canvas.height * 0.62, p.canvas.width, p.canvas.height * 0.38);
  cloudBank(p, p.canvas.height * 0.48, p.canvas.height * 0.52, 21, [252, 252, 255]);
}

function atlantic(p: Paint): void {
  const { canvas } = p;
  const w = canvas.width;
  const h = canvas.height;
  sky(p, '#4f8fd8', '#c4dcef', 0.42);
  sea(p, 0.42, '#0d3f73', '#3d77a8', 5);
  // Left half: open sea with the Desertas low on the horizon; right half: Madeira close.
  island(p, w * 0.12, w * 0.3, h * 0.425, h * 0.395, 31, false);
  island(p, w * 0.32, w * 0.4, h * 0.425, h * 0.405, 37, false);
  island(p, w * 0.58, w * 1.05, h * 0.45, h * 0.27, 43, true);
  cloudBank(p, h * 0.2, h * 0.12, 47, [245, 247, 250], false);
}

function runway(p: Paint): void {
  const { g, canvas } = p;
  const w = canvas.width;
  const h = canvas.height;
  sky(p, '#5d9ae0', '#cfe2f2', 0.42);
  island(p, -w * 0.2, w * 1.2, h * 0.46, h * 0.18, 53, true);
  g.fillStyle = '#7d7f80';
  g.fillRect(0, h * 0.46, w, h * 0.54);
  g.fillStyle = '#d7d7d2';
  for (let x = 0; x < w; x += 70) g.fillRect(x, h * 0.62, 38, 5);
  g.fillStyle = '#6d8f4b';
  g.fillRect(0, h * 0.46, w, h * 0.05);
}

/** Paint one plate; the Atlantic is 2:1 for the pan in shot 14. */
export function paintPlate(plate: Plate, scale = 1): Paint {
  const height = Math.round(768 * scale);
  const width = Math.round((plate === 'atlantic' ? 2048 : 1152) * scale);
  const p = paint(width, height);
  if (plate === 'apron') apron(p);
  else if (plate === 'clouds') clouds(p);
  else if (plate === 'atlantic') atlantic(p);
  else runway(p);
  return p;
}
