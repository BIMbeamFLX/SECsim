/** Procedural decal artwork: the Bitcoin sign and the number plate, drawn on a canvas. */

/** Brand orange of the Bitcoin sign. */
export const BITCOIN_ORANGE = '#F7931A';

/** Clockwise tilt of the sign, radians (14 degrees). */
export const LOGO_TILT_RAD = (14 * Math.PI) / 180;

/** The path commands the artwork needs; a CanvasRenderingContext2D satisfies it. */
export interface PathSink {
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, radius: number, start: number, end: number): void;
  rect(x: number, y: number, width: number, height: number): void;
  closePath(): void;
}

/** Add a shape with a flat left edge and a round right end between y0 and y1. */
function bowl(sink: PathSink, left: number, right: number, y0: number, y1: number): void {
  const radius = (y1 - y0) / 2;
  sink.moveTo(left, y0);
  sink.lineTo(right - radius, y0);
  sink.arc(right - radius, y0 + radius, radius, -Math.PI / 2, Math.PI / 2);
  sink.lineTo(left, y1);
  sink.closePath();
}

/**
 * Trace the solid parts of an upright B with two strokes above and below.
 * Unit box: x and y from -0.5 to 0.5, y pointing down.
 */
export function traceBitcoinBody(sink: PathSink): void {
  sink.beginPath();
  bowl(sink, -0.21, 0.27, -0.36, 0.03);
  bowl(sink, -0.21, 0.34, -0.05, 0.36);
  sink.rect(-0.33, -0.36, 0.14, 0.11);
  sink.rect(-0.33, 0.25, 0.14, 0.11);
  for (const x of [-0.115, 0.045]) {
    sink.rect(x, -0.5, 0.075, 0.16);
    sink.rect(x, 0.34, 0.075, 0.16);
  }
}

/** Trace the two openings of the B; same unit box as traceBitcoinBody. */
export function traceBitcoinCounters(sink: PathSink): void {
  sink.beginPath();
  bowl(sink, -0.06, 0.135, -0.25, -0.09);
  bowl(sink, -0.06, 0.19, 0.07, 0.25);
}

/** Draw the sign: white disc, orange tilted B. The canvas stays transparent around the disc. */
export function drawBitcoinLogo(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = Math.min(canvas.width, canvas.height);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = BITCOIN_ORANGE;
  ctx.lineWidth = size * 0.022;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.445, 0, Math.PI * 2);
  ctx.stroke();
  ctx.rotate(LOGO_TILT_RAD);
  ctx.scale(size * 0.62, size * 0.62);
  ctx.translate(-0.005, 0);
  ctx.fillStyle = BITCOIN_ORANGE;
  traceBitcoinBody(ctx);
  ctx.fill('nonzero');
  ctx.fillStyle = '#ffffff';
  traceBitcoinCounters(ctx);
  ctx.fill('nonzero');
  ctx.restore();
}

/** The rear plate picture (art2d.ts, ORDERS-b3.md A1): white film, rolled border, two screws. */
export const SCOOTER_PLATE_ART = 'world-scooter-plate' as const;

/** The plate inside its 256 x 256 picture: centred, 256 x 166, transparent above and below. */
export const SCOOTER_PLATE_AREA = [0, 45, 256, 166] as const;

/**
 * Paint a number plate with the given text: the painted plate (or, until it loads and when it
 * fails, white in a dark rounded frame) and dark letters between the screws.
 */
export function paintPlate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
  image: CanvasImageSource | null,
): void {
  const frame = height * 0.07;
  const radius = height * 0.14;
  ctx.clearRect(0, 0, width, height);
  if (image) {
    const [sx, sy, sw, sh] = SCOOTER_PLATE_AREA;
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
  } else {
    ctx.fillStyle = '#16181c';
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, radius);
    ctx.fill();
    ctx.fillStyle = '#f4f4ee';
    ctx.beginPath();
    ctx.roundRect(frame, frame, width - frame * 2, height - frame * 2, radius - frame);
    ctx.fill();
  }
  ctx.fillStyle = '#16181c';
  ctx.font = `bold ${Math.round(height * 0.62)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height * 0.54, image ? width * 0.7 : width - frame * 4);
}

/** Draw a number plate with the given text: white, dark frame, dark letters. */
export function drawPlate(canvas: HTMLCanvasElement, text: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  paintPlate(ctx, canvas.width, canvas.height, text, null);
}
