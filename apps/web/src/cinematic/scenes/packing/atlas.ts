/**
 * The bedroom's one texture: wood grain, woodchip wallpaper, cloth, the rug, the posters and
 * the other pictures of the room, painted on a canvas (1024 px, 512 px on the low tier). All
 * motifs are invented: no brand, no real place. The only lettering is the three tags of PACK!
 * (their words are lines in script/lines.ts). Nothing here is saturated orange; that colour
 * belongs to the suitcase alone (the bridge keeps it while the room is grey).
 */
import { type Art2dKey, loadArt2d } from '../../../art2d';
import { lineText } from '../../script/text';
import { createRng } from '../../../util/random';
import { ATLAS_UNITS, type Rect, WHITE } from './batch';

/** Wood grain: four strips, each a plank's width; a plank maps to a window of one strip. */
export const GRAIN: Rect = { x: 0, y: 16, w: 1024, h: 128 };
/** Number of grain strips in GRAIN. */
export const GRAIN_STRIPS = 4;

export const PLASTER: Rect = { x: 0, y: 148, w: 252, h: 252 };
export const DUVET: Rect = { x: 256, y: 148, w: 252, h: 252 };
export const RUG: Rect = { x: 512, y: 148, w: 320, h: 220 };
export const LINING: Rect = { x: 836, y: 148, w: 124, h: 124 };
export const KEYS: Rect = { x: 836, y: 276, w: 124, h: 86 };
export const SOCKET: Rect = { x: 964, y: 148, w: 56, h: 56 };
export const CLOCK: Rect = { x: 964, y: 208, w: 56, h: 28 };
export const PHONE: Rect = { x: 964, y: 240, w: 56, h: 100 };
export const POSTER_MAP: Rect = { x: 0, y: 404, w: 320, h: 224 };
export const POSTER_MOON: Rect = { x: 324, y: 404, w: 192, h: 272 };
export const CALENDAR: Rect = { x: 520, y: 372, w: 156, h: 208 };
export const CARDS: readonly Rect[] = [
  { x: 680, y: 372, w: 96, h: 68 },
  { x: 780, y: 372, w: 96, h: 68 },
  { x: 880, y: 372, w: 96, h: 68 },
];
export const SCREEN: Rect = { x: 680, y: 444, w: 200, h: 124 };
export const CORK: Rect = { x: 884, y: 444, w: 136, h: 124 };
export const MESH: Rect = { x: 520, y: 584, w: 160, h: 92 };
export const OUTSIDE: Rect = { x: 0, y: 680, w: 512, h: 340 };
/** Veneer of the furniture: one figured sheet without seams; a part maps to a window of it. */
export const VENEER: Rect = { x: 516, y: 680, w: 504, h: 160 };
/** The tags of PACK!: "14" on the cables, MANDATORY on the bat, FOR LATER on the antenna. */
export const TAG_CABLES: Rect = { x: 520, y: 846, w: 96, h: 48 };
export const TAG_BAT: Rect = { x: 620, y: 846, w: 200, h: 48 };
export const TAG_ANTENNA: Rect = { x: 824, y: 846, w: 196, h: 48 };

/** Every rectangle of the atlas by name (tests check that none overlap). */
export const ATLAS_RECTS: Readonly<Record<string, Rect>> = {
  WHITE: { x: 0, y: 0, w: 16, h: 16 },
  GRAIN,
  PLASTER,
  DUVET,
  RUG,
  LINING,
  KEYS,
  SOCKET,
  CLOCK,
  PHONE,
  POSTER_MAP,
  POSTER_MOON,
  CALENDAR,
  CARD_0: CARDS[0] as Rect,
  CARD_1: CARDS[1] as Rect,
  CARD_2: CARDS[2] as Rect,
  SCREEN,
  CORK,
  MESH,
  OUTSIDE,
  VENEER,
  TAG_CABLES,
  TAG_BAT,
  TAG_ANTENNA,
};

/**
 * The bedroom print (ORDERS-b4.md I2), one set at twice its cell size: the chart, the moon, the
 * calendar, the three postcards, the window view and the blank tags. No saturated orange.
 */
export const BEDROOM_ART = {
  chart: 'bedroom-chart',
  moon: 'bedroom-moon',
  calendar: 'bedroom-calendar',
  card0: 'bedroom-postcards-beach',
  card1: 'bedroom-postcards-ridges',
  card2: 'bedroom-postcards-ship',
  window: 'bedroom-window',
  tagShort: 'bedroom-tags-short',
  tagLong: 'bedroom-tags-long',
} as const satisfies Record<string, Art2dKey>;

/** A loaded picture of the bedroom print by name; the missing ones keep their code drawing. */
export type BedroomPictures = Partial<Record<keyof typeof BEDROOM_ART, CanvasImageSource>>;

/** The atlas cell of each picture (the tags are painted with their words, paintTags). */
export const BEDROOM_CELLS: Readonly<Record<'chart' | 'moon' | 'calendar' | 'card0' | 'card1' |
  'card2' | 'window', Rect>> = {
  chart: POSTER_MAP,
  moon: POSTER_MOON,
  calendar: CALENDAR,
  card0: CARDS[0] as Rect,
  card1: CARDS[1] as Rect,
  card2: CARDS[2] as Rect,
  window: OUTSIDE,
};

/**
 * Where a tag's word goes on the painted tag, as fractions of its width: right of the hole and
 * the string. The long tag shows its centre 196 of 200 parts (TAG_ANTENNA is a little shorter
 * than TAG_BAT), cut evenly from both ends.
 */
export const TAG_WORD = { short: [0.3, 0.94], long: [0.19, 0.95] } as const;

/** Load every picture of the bedroom print; resolves the ones that loaded. */
export async function loadBedroomPictures(): Promise<BedroomPictures> {
  const entries = await Promise.all(
    (Object.entries(BEDROOM_ART) as [keyof typeof BEDROOM_ART, Art2dKey][]).map(
      async ([name, key]) => [name, await loadArt2d(key)] as const,
    ),
  );
  const out: BedroomPictures = {};
  for (const [name, image] of entries) if (image) out[name] = image;
  return out;
}

/** A window of one grain strip: strip index and where along it (0..1), half a strip long. */
export function grainWindow(strip: number, along: number): Rect {
  const h = GRAIN.h / GRAIN_STRIPS;
  const w = GRAIN.w / 2;
  const k = ((strip % GRAIN_STRIPS) + GRAIN_STRIPS) % GRAIN_STRIPS;
  return { x: GRAIN.x + Math.min(Math.max(along, 0), 1) * (GRAIN.w - w), y: GRAIN.y + k * h, w, h };
}

/** A window of the veneer sheet, half its size: (at, down) in 0..1 pick where. */
export function veneerWindow(at: number, down: number): Rect {
  const w = VENEER.w / 2;
  const h = VENEER.h / 2;
  const clamp = (v: number): number => Math.min(Math.max(v, 0), 1);
  return { x: VENEER.x + clamp(at) * (VENEER.w - w), y: VENEER.y + clamp(down) * (VENEER.h - h), w, h };
}

type G = CanvasRenderingContext2D;

function fill(g: G, r: Rect, color: string): void {
  g.fillStyle = color;
  g.fillRect(r.x, r.y, r.w, r.h);
}

/** Run draw with the origin at the rectangle's corner and drawing clipped to it. */
function inside(g: G, r: Rect, draw: () => void): void {
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  g.translate(r.x, r.y);
  draw();
  g.restore();
}

function paintGrain(g: G): void {
  const rng = createRng('bedroom-grain');
  const h = GRAIN.h / GRAIN_STRIPS;
  for (let k = 0; k < GRAIN_STRIPS; k += 1) {
    const top = GRAIN.y + k * h;
    const tone = 228 + Math.round(rng.range(-10, 10));
    g.fillStyle = `rgb(${tone}, ${tone - 5}, ${tone - 12})`;
    g.fillRect(GRAIN.x, top, GRAIN.w, h);
    for (let i = 0; i < 9; i += 1) {
      const y = top + 3 + rng.range(0, h - 6);
      g.strokeStyle = `rgba(70, 52, 34, ${rng.range(0.07, 0.2).toFixed(3)})`;
      g.lineWidth = rng.range(0.6, 1.6);
      g.beginPath();
      g.moveTo(GRAIN.x, y);
      for (let x = 64; x <= GRAIN.w; x += 64) {
        g.lineTo(GRAIN.x + x, y + rng.range(-2.2, 2.2));
      }
      g.stroke();
    }
    for (let i = 0; i < 2; i += 1) {
      const x = GRAIN.x + rng.range(40, GRAIN.w - 40);
      const y = top + rng.range(9, h - 9);
      g.strokeStyle = 'rgba(70, 50, 30, 0.14)';
      g.lineWidth = 1;
      for (let ring = 1; ring <= 3; ring += 1) {
        g.beginPath();
        g.ellipse(x, y, ring * 3.2, ring * 1.3, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // The seam between two boards.
    g.fillStyle = 'rgba(30, 22, 14, 0.55)';
    g.fillRect(GRAIN.x, top, GRAIN.w, 1.5);
    g.fillStyle = 'rgba(255, 250, 240, 0.25)';
    g.fillRect(GRAIN.x, top + 1.5, GRAIN.w, 1);
  }
}

function paintVeneer(g: G): void {
  const rng = createRng('bedroom-veneer');
  fill(g, VENEER, 'rgb(232, 226, 214)');
  inside(g, VENEER, () => {
    for (let i = 0; i < 46; i += 1) {
      const y = rng.range(-6, 166);
      const bow = rng.range(-7, 7);
      g.strokeStyle = `rgba(84, 62, 40, ${rng.range(0.05, 0.16).toFixed(3)})`;
      g.lineWidth = rng.range(0.6, 2);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(170, y + bow, 340, y - bow, 504, y + rng.range(-3, 3));
      g.stroke();
    }
    for (let i = 0; i < 3; i += 1) {
      const x = rng.range(60, 440);
      const y = rng.range(30, 130);
      g.strokeStyle = 'rgba(84, 62, 40, 0.1)';
      g.lineWidth = 1.2;
      for (let ring = 1; ring <= 4; ring += 1) {
        g.beginPath();
        g.ellipse(x, y, ring * 22, ring * 4, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
  });
}

function paintPlaster(g: G): void {
  const rng = createRng('bedroom-plaster');
  fill(g, PLASTER, 'rgb(236, 233, 226)');
  inside(g, PLASTER, () => {
    for (let i = 0; i < 26; i += 1) {
      const tone = rng.chance(0.5) ? '255, 255, 250' : '150, 145, 135';
      g.fillStyle = `rgba(${tone}, 0.05)`;
      g.beginPath();
      g.ellipse(rng.range(0, 252), rng.range(0, 252), rng.range(18, 50), rng.range(14, 40), 0, 0, 7);
      g.fill();
    }
    // Woodchip: small raised flecks.
    for (let i = 0; i < 900; i += 1) {
      const x = rng.range(0, 252);
      const y = rng.range(0, 252);
      g.fillStyle = 'rgba(120, 112, 100, 0.13)';
      g.fillRect(x, y + 0.8, rng.range(1, 2.6), 1);
      g.fillStyle = 'rgba(255, 255, 252, 0.5)';
      g.fillRect(x, y, rng.range(1, 2.6), 0.9);
    }
  });
}

function paintDuvet(g: G): void {
  fill(g, DUVET, 'rgb(108, 122, 140)');
  inside(g, DUVET, () => {
    // A plain check, washed often.
    for (let i = 0; i < 252; i += 28) {
      g.fillStyle = 'rgba(230, 236, 244, 0.16)';
      g.fillRect(i + 6, 0, 3, 252);
      g.fillRect(0, i + 6, 252, 3);
      g.fillStyle = 'rgba(30, 40, 58, 0.14)';
      g.fillRect(i + 16, 0, 8, 252);
      g.fillRect(0, i + 16, 252, 8);
    }
    g.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let i = 0; i < 252; i += 2) g.fillRect(0, i, 252, 1);
  });
}

function paintRug(g: G): void {
  const rng = createRng('bedroom-rug');
  fill(g, RUG, 'rgb(128, 124, 120)');
  inside(g, RUG, () => {
    for (let y = 0; y < 220; y += 3) {
      g.fillStyle = `rgba(${rng.chance(0.5) ? '255, 255, 255' : '0, 0, 0'}, 0.045)`;
      g.fillRect(0, y, 320, 1.5);
    }
    g.strokeStyle = 'rgb(205, 198, 186)';
    g.lineWidth = 6;
    g.strokeRect(14, 14, 292, 192);
    g.strokeStyle = 'rgb(84, 118, 122)';
    g.lineWidth = 3;
    g.strokeRect(26, 26, 268, 168);
    g.fillStyle = 'rgba(205, 198, 186, 0.75)';
    for (let i = 0; i < 6; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        const x = 56 + i * 42;
        const y = 62 + j * 48;
        g.beginPath();
        g.moveTo(x, y - 9);
        g.lineTo(x + 9, y);
        g.lineTo(x, y + 9);
        g.lineTo(x - 9, y);
        g.closePath();
        g.fill();
      }
    }
    // Worn where the feet land.
    g.fillStyle = 'rgba(160, 156, 150, 0.35)';
    g.beginPath();
    g.ellipse(150, 70, 70, 30, 0, 0, 7);
    g.fill();
  });
}

function paintLining(g: G): void {
  fill(g, LINING, 'rgb(56, 61, 70)');
  inside(g, LINING, () => {
    g.strokeStyle = 'rgba(210, 220, 235, 0.14)';
    g.lineWidth = 1;
    for (let i = -124; i < 248; i += 15.5) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 124, 124);
      g.moveTo(i + 124, 0);
      g.lineTo(i, 124);
      g.stroke();
    }
  });
}

function paintKeys(g: G): void {
  fill(g, KEYS, 'rgb(46, 48, 53)');
  inside(g, KEYS, () => {
    g.fillStyle = 'rgb(24, 25, 28)';
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 13; col += 1) {
        g.fillRect(6 + col * 8.7, 6 + row * 8.4, 7, 6.6);
      }
    }
    g.fillStyle = 'rgb(58, 60, 66)';
    g.fillRect(42, 54, 40, 26);
  });
}

function paintSmall(g: G): void {
  // Wall socket: one outlet of a double plate.
  fill(g, SOCKET, 'rgb(234, 232, 226)');
  inside(g, SOCKET, () => {
    g.strokeStyle = 'rgba(120, 116, 108, 0.6)';
    g.lineWidth = 1.5;
    g.strokeRect(2, 2, 52, 52);
    g.fillStyle = 'rgb(206, 203, 196)';
    g.beginPath();
    g.arc(28, 28, 17, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgb(48, 46, 44)';
    for (const x of [21, 35]) {
      g.beginPath();
      g.arc(x, 28, 2.6, 0, Math.PI * 2);
      g.fill();
    }
  });
  // Alarm clock: twenty to six, in segments (no lettering).
  fill(g, CLOCK, 'rgb(6, 10, 8)');
  inside(g, CLOCK, () => {
    g.strokeStyle = 'rgb(150, 255, 190)';
    g.lineWidth = 2.4;
    g.lineCap = 'round';
    const SEGMENTS: Record<string, readonly number[]> = { 0: [0, 1, 2, 4, 5, 6], 4: [1, 2, 3, 5], 5: [0, 1, 3, 5, 6] };
    const digit = (x: number, which: string): void => {
      // Segments: 0 top, 1 upper left, 2 upper right, 3 middle, 4 lower left, 5 lower right, 6 bottom.
      const lines: readonly (readonly [number, number, number, number])[] = [
        [1, 0, 7, 0],
        [0, 1, 0, 7],
        [8, 1, 8, 7],
        [1, 8, 7, 8],
        [0, 9, 0, 15],
        [8, 9, 8, 15],
        [1, 16, 7, 16],
      ];
      for (const index of SEGMENTS[which] ?? []) {
        const line = lines[index];
        if (!line) continue;
        g.beginPath();
        g.moveTo(x + line[0], 6 + line[1]);
        g.lineTo(x + line[2], 6 + line[3]);
        g.stroke();
      }
    };
    digit(10, '5');
    digit(28, '4');
    digit(41, '0');
    g.fillStyle = 'rgb(150, 255, 190)';
    g.fillRect(22, 10, 2.4, 2.4);
    g.fillRect(22, 17, 2.4, 2.4);
  });
  // Phone on the charger: a dark lock screen with a charge ring.
  fill(g, PHONE, 'rgb(10, 12, 18)');
  inside(g, PHONE, () => {
    const glow = g.createLinearGradient(0, 0, 0, 100);
    glow.addColorStop(0, 'rgb(34, 46, 74)');
    glow.addColorStop(1, 'rgb(12, 14, 22)');
    g.fillStyle = glow;
    g.fillRect(3, 3, 50, 94);
    g.strokeStyle = 'rgb(120, 230, 150)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(28, 46, 13, -Math.PI / 2, Math.PI * 1.1);
    g.stroke();
    g.fillStyle = 'rgba(220, 230, 245, 0.7)';
    g.fillRect(16, 74, 24, 3);
    g.fillRect(20, 81, 16, 2);
  });
}

function paintPosters(g: G): void {
  const rng = createRng('bedroom-posters');
  // An old sea chart of an island that does not exist.
  fill(g, POSTER_MAP, 'rgb(222, 211, 184)');
  inside(g, POSTER_MAP, () => {
    g.strokeStyle = 'rgba(96, 84, 60, 0.22)';
    g.lineWidth = 1;
    for (let x = 20; x < 320; x += 40) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 224);
      g.stroke();
    }
    for (let y = 12; y < 224; y += 40) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(320, y);
      g.stroke();
    }
    const coast: [number, number][] = [];
    for (let i = 0; i < 26; i += 1) {
      const a = (i / 26) * Math.PI * 2;
      const r = 1 + rng.range(-0.2, 0.2) + 0.18 * Math.sin(a * 3);
      coast.push([158 + Math.cos(a) * 96 * r, 112 + Math.sin(a) * 44 * r]);
    }
    const trace = (): void => {
      g.beginPath();
      coast.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
      g.closePath();
    };
    trace();
    g.fillStyle = 'rgb(158, 168, 132)';
    g.fill();
    g.strokeStyle = 'rgb(72, 64, 48)';
    g.lineWidth = 2;
    g.stroke();
    g.strokeStyle = 'rgba(72, 64, 48, 0.4)';
    g.lineWidth = 1;
    for (let ring = 1; ring <= 3; ring += 1) {
      g.beginPath();
      g.ellipse(150 + ring * 4, 108, 70 - ring * 18, 26 - ring * 6, 0.1, 0, Math.PI * 2);
      g.stroke();
    }
    // A dashed course in from the edge, and a mark where it ends.
    g.setLineDash([7, 5]);
    g.strokeStyle = 'rgb(60, 80, 110)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(8, 200);
    g.bezierCurveTo(60, 190, 70, 150, 118, 138);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = 'rgb(170, 40, 50)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(113, 131);
    g.lineTo(125, 145);
    g.moveTo(125, 131);
    g.lineTo(113, 145);
    g.stroke();
    // Compass rose.
    g.translate(276, 46);
    g.fillStyle = 'rgb(72, 64, 48)';
    for (let i = 0; i < 4; i += 1) {
      g.rotate(Math.PI / 2);
      g.beginPath();
      g.moveTo(0, -24);
      g.lineTo(5, 0);
      g.lineTo(-5, 0);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = 'rgb(72, 64, 48)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(0, 0, 15, 0, Math.PI * 2);
    g.stroke();
  });
  // A moon over ridges, screen-print style.
  fill(g, POSTER_MOON, 'rgb(28, 36, 58)');
  inside(g, POSTER_MOON, () => {
    g.fillStyle = 'rgba(235, 238, 245, 0.8)';
    for (let i = 0; i < 40; i += 1) g.fillRect(rng.range(4, 188), rng.range(4, 150), 1.3, 1.3);
    g.fillStyle = 'rgb(232, 228, 214)';
    g.beginPath();
    g.arc(96, 92, 46, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(180, 176, 164, 0.6)';
    for (const [x, y, r] of [[80, 78, 9], [112, 104, 13], [100, 68, 5]] as const) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    const ridges = ['rgb(64, 84, 110)', 'rgb(44, 60, 86)', 'rgb(18, 24, 40)'];
    ridges.forEach((color, k) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, 272);
      let y = 150 + k * 34;
      g.lineTo(0, y);
      for (let x = 16; x <= 192; x += 16) {
        y = 150 + k * 34 + rng.range(-16, 16);
        g.lineTo(x, y);
      }
      g.lineTo(192, 272);
      g.closePath();
      g.fill();
    });
    g.strokeStyle = 'rgb(232, 228, 214)';
    g.lineWidth = 3;
    g.strokeRect(7, 7, 178, 258);
  });
}

function paintDesk(g: G): void {
  const rng = createRng('bedroom-desk');
  // Wall calendar: a month of crossed-out days, one circled.
  fill(g, CALENDAR, 'rgb(240, 238, 232)');
  inside(g, CALENDAR, () => {
    const sky = g.createLinearGradient(0, 0, 0, 74);
    sky.addColorStop(0, 'rgb(92, 138, 150)');
    sky.addColorStop(1, 'rgb(170, 204, 204)');
    g.fillStyle = sky;
    g.fillRect(6, 6, 144, 68);
    g.fillStyle = 'rgb(56, 96, 112)';
    g.beginPath();
    g.moveTo(6, 74);
    for (let x = 6; x <= 150; x += 12) g.lineTo(x, 56 + 7 * Math.sin(x * 0.11));
    g.lineTo(150, 74);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(60, 60, 60, 0.35)';
    g.lineWidth = 1;
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 7; col += 1) {
        const x = 9 + col * 20;
        const y = 84 + row * 23;
        g.strokeRect(x, y, 18, 20);
        const day = row * 7 + col;
        if (day < 19) {
          g.strokeStyle = 'rgba(40, 44, 60, 0.75)';
          g.beginPath();
          g.moveTo(x + 4, y + 4);
          g.lineTo(x + 14, y + 16);
          g.moveTo(x + 14, y + 4);
          g.lineTo(x + 4, y + 16);
          g.stroke();
          g.strokeStyle = 'rgba(60, 60, 60, 0.35)';
        }
        if (day === 19) {
          g.strokeStyle = 'rgb(190, 40, 56)';
          g.lineWidth = 2.5;
          g.beginPath();
          g.ellipse(x + 9, y + 10, 10, 11, 0.2, 0, Math.PI * 2);
          g.stroke();
          g.lineWidth = 1;
          g.strokeStyle = 'rgba(60, 60, 60, 0.35)';
        }
      }
    }
  });
  // Postcards: a beach, pink ridges, a sailing ship at night.
  const [beach, ridges, ship] = CARDS;
  if (beach) {
    fill(g, beach, 'rgb(120, 190, 200)');
    inside(g, beach, () => {
      g.fillStyle = 'rgb(60, 130, 160)';
      g.fillRect(0, 34, 96, 14);
      g.fillStyle = 'rgb(226, 214, 184)';
      g.fillRect(0, 46, 96, 22);
      g.strokeStyle = 'rgb(40, 60, 50)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(68, 62);
      g.quadraticCurveTo(64, 36, 72, 20);
      g.stroke();
      g.lineWidth = 2.5;
      for (const [dx, dy] of [[-16, 2], [-12, -8], [0, -12], [12, -6], [16, 4]] as const) {
        g.beginPath();
        g.moveTo(72, 20);
        g.quadraticCurveTo(72 + dx / 2, 14 + dy, 72 + dx, 22 + dy);
        g.stroke();
      }
    });
  }
  if (ridges) {
    fill(g, ridges, 'rgb(238, 196, 206)');
    inside(g, ridges, () => {
      ['rgb(200, 130, 160)', 'rgb(140, 84, 130)', 'rgb(70, 50, 96)'].forEach((color, k) => {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, 68);
        for (let x = 0; x <= 96; x += 12) g.lineTo(x, 28 + k * 12 + rng.range(-7, 7));
        g.lineTo(96, 68);
        g.closePath();
        g.fill();
      });
    });
  }
  if (ship) {
    fill(g, ship, 'rgb(24, 34, 62)');
    inside(g, ship, () => {
      g.fillStyle = 'rgb(226, 226, 210)';
      g.beginPath();
      g.arc(74, 16, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgb(40, 58, 96)';
      g.fillRect(0, 48, 96, 20);
      g.fillStyle = 'rgb(8, 10, 18)';
      g.beginPath();
      g.moveTo(22, 46);
      g.lineTo(62, 46);
      g.lineTo(56, 54);
      g.lineTo(28, 54);
      g.closePath();
      g.fill();
      g.fillRect(40, 16, 2, 30);
      g.fillRect(52, 24, 2, 22);
      g.beginPath();
      g.moveTo(42, 18);
      g.lineTo(42, 40);
      g.lineTo(26, 40);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(54, 26);
      g.lineTo(54, 42);
      g.lineTo(64, 42);
      g.closePath();
      g.fill();
    });
  }
  // Laptop screen: a spreadsheet, the 9-to-5 still open.
  fill(g, SCREEN, 'rgb(226, 229, 233)');
  inside(g, SCREEN, () => {
    g.fillStyle = 'rgb(66, 78, 96)';
    g.fillRect(0, 0, 200, 12);
    g.fillStyle = 'rgb(200, 205, 212)';
    g.fillRect(0, 12, 200, 9);
    g.fillRect(0, 12, 14, 112);
    g.strokeStyle = 'rgba(120, 128, 140, 0.55)';
    g.lineWidth = 0.8;
    for (let x = 14; x < 200; x += 31) {
      g.beginPath();
      g.moveTo(x, 12);
      g.lineTo(x, 124);
      g.stroke();
    }
    for (let y = 21; y < 124; y += 8.6) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(200, y);
      g.stroke();
    }
    for (let row = 0; row < 11; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        if (rng.chance(0.3)) continue;
        g.fillStyle = col === 4 && row % 4 === 1 ? 'rgb(190, 70, 80)' : 'rgb(110, 118, 132)';
        g.fillRect(17 + col * 31, 24 + row * 8.6, rng.range(8, 24), 3);
      }
    }
  });
  // Cork of the pin board.
  fill(g, CORK, 'rgb(172, 144, 110)');
  inside(g, CORK, () => {
    for (let i = 0; i < 420; i += 1) {
      g.fillStyle = `rgba(${rng.chance(0.5) ? '90, 66, 40' : '226, 204, 170'}, 0.22)`;
      g.fillRect(rng.range(0, 136), rng.range(0, 124), rng.range(1, 3.5), rng.range(1, 3));
    }
  });
  // Divider of the suitcase lid: netting with a zip.
  fill(g, MESH, 'rgb(50, 54, 62)');
  inside(g, MESH, () => {
    g.strokeStyle = 'rgba(190, 198, 212, 0.16)';
    g.lineWidth = 0.8;
    for (let i = -92; i < 160; i += 7) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 92, 92);
      g.moveTo(i + 92, 0);
      g.lineTo(i, 92);
      g.stroke();
    }
    g.fillStyle = 'rgb(30, 32, 38)';
    g.fillRect(0, 12, 160, 7);
    g.fillStyle = 'rgb(150, 154, 162)';
    for (let x = 2; x < 160; x += 4) g.fillRect(x, 14, 2, 3);
    g.fillRect(120, 10, 9, 11);
    g.fillStyle = 'rgb(34, 37, 44)';
    g.fillRect(42, 19, 9, 73);
    g.fillRect(108, 19, 9, 73);
  });
}

function paintOutside(g: G): void {
  const rng = createRng('bedroom-outside');
  inside(g, OUTSIDE, () => {
    // Before sunrise: deep blue above, a pale band over the roofs.
    const sky = g.createLinearGradient(0, 0, 0, 340);
    sky.addColorStop(0, 'rgb(74, 104, 152)');
    sky.addColorStop(0.45, 'rgb(150, 176, 206)');
    sky.addColorStop(0.72, 'rgb(232, 212, 196)');
    sky.addColorStop(1, 'rgb(214, 200, 196)');
    g.fillStyle = sky;
    g.fillRect(0, 0, 512, 340);
    g.fillStyle = 'rgba(240, 236, 232, 0.5)';
    for (let i = 0; i < 5; i += 1) {
      g.beginPath();
      g.ellipse(rng.range(40, 470), rng.range(60, 170), rng.range(50, 110), rng.range(5, 11), 0, 0, 7);
      g.fill();
    }
    // The blocks across the street, a few windows already lit.
    let x = -10;
    while (x < 512) {
      const w = rng.range(64, 120);
      const top = rng.range(150, 250);
      const tone = Math.round(rng.range(84, 112));
      g.fillStyle = `rgb(${tone}, ${tone + 8}, ${tone + 20})`;
      g.fillRect(x, top, w, 340 - top);
      g.fillStyle = `rgb(${tone - 22}, ${tone - 16}, ${tone - 4})`;
      g.fillRect(x, top, w, 5);
      for (let wy = top + 14; wy < 330; wy += 22) {
        for (let wx = x + 8; wx < x + w - 12; wx += 17) {
          g.fillStyle = rng.chance(0.14) ? 'rgb(255, 232, 176)' : `rgb(${tone - 30}, ${tone - 24}, ${tone - 8})`;
          g.fillRect(wx, wy, 9, 12);
        }
      }
      if (rng.chance(0.6)) {
        g.fillStyle = 'rgb(60, 64, 76)';
        g.fillRect(x + w * rng.range(0.2, 0.8), top - 22, 1.6, 22);
      }
      x += w + rng.range(-6, 10);
    }
  });
}

/**
 * A paper tag with a hole and its word in thick ink, the word shrunk to fit: the painted manila
 * tag (`picture`, its word span in TAG_WORD) or the code's plain tag.
 */
function paintTag(g: G, r: Rect, key: string, paper: string,
  picture?: { image: CanvasImageSource; span: readonly [number, number] }): void {
  inside(g, r, () => {
    let left = 20;
    let room = r.w - 30;
    if (picture) {
      // Cut the picture to the cell's aspect evenly from both ends, never stretched.
      const { width, height } = picture.image as { width: number; height: number };
      const cut = Math.max(0, width - (height * r.w) / r.h) / 2;
      g.drawImage(picture.image, cut, 0, width - 2 * cut, height, 0, 0, r.w, r.h);
      left = r.w * picture.span[0];
      room = r.w * (picture.span[1] - picture.span[0]);
    } else {
      g.fillStyle = paper;
      g.fillRect(0, 0, r.w, r.h);
      g.strokeStyle = 'rgba(40, 36, 30, 0.55)';
      g.lineWidth = 2;
      g.strokeRect(1.5, 1.5, r.w - 3, r.h - 3);
      g.fillStyle = 'rgb(60, 56, 50)';
      g.beginPath();
      g.arc(10, r.h / 2, 3.5, 0, Math.PI * 2);
      g.fill();
    }
    const word = lineText(key);
    let size = 34;
    g.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
    const width = g.measureText(word).width;
    if (width > room) size = Math.floor((size * room) / width);
    g.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
    g.fillStyle = 'rgb(22, 20, 18)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(word, left + room / 2, r.h / 2 + 1);
  });
}

function paintTags(g: G, pictures: BedroomPictures): void {
  const short = pictures.tagShort ? { image: pictures.tagShort, span: TAG_WORD.short } : undefined;
  const long = pictures.tagLong ? { image: pictures.tagLong, span: TAG_WORD.long } : undefined;
  paintTag(g, TAG_CABLES, 'pack.tag.cables', 'rgb(238, 230, 208)', short);
  paintTag(g, TAG_BAT, 'pack.tag.bat', 'rgb(238, 230, 208)', long);
  paintTag(g, TAG_ANTENNA, 'pack.tag.antenna', 'rgb(236, 224, 150)', long);
}

/** Lay the loaded pictures of the print over their cells (each at its own aspect). */
function paintPictures(g: G, pictures: BedroomPictures): void {
  for (const [name, r] of Object.entries(BEDROOM_CELLS) as [keyof typeof BEDROOM_CELLS, Rect][]) {
    const image = pictures[name];
    if (image) g.drawImage(image, r.x, r.y, r.w, r.h);
  }
}

/**
 * Paint the whole atlas into g, which is px texels across: the code drawing, then the loaded
 * pictures of the bedroom print over their cells, then the words of the tags.
 */
export function paintAtlas(
  g: CanvasRenderingContext2D,
  px: number,
  pictures: BedroomPictures = {},
): void {
  g.save();
  g.scale(px / ATLAS_UNITS, px / ATLAS_UNITS);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, ATLAS_UNITS, ATLAS_UNITS);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, WHITE.x * 2 + WHITE.w, WHITE.y * 2 + WHITE.h);
  paintGrain(g);
  paintVeneer(g);
  paintPlaster(g);
  paintDuvet(g);
  paintRug(g);
  paintLining(g);
  paintKeys(g);
  paintSmall(g);
  paintPosters(g);
  paintDesk(g);
  paintOutside(g);
  paintPictures(g, pictures);
  paintTags(g, pictures);
  g.restore();
}
