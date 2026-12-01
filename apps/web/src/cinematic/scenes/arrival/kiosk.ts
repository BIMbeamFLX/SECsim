/**
 * Props of the arrival v3 forecourt (docs/ARRIVAL-V3.md 3.1), built in code: Dona Graça's kiosk
 * ("SATS · STAMPS · SIM CARDS", an invented local business), the tour bus that swallows a
 * cruise group (invented, no real operator), the easel the seal sign leans on (nobody holds
 * it) and the paper note on the scooter seat. Frame of each prop: y = 0 on the paving.
 */
import { BoxGeometry, CylinderGeometry, DoubleSide, Group, PlaneGeometry } from 'three';
import { ART2D, type Art2dKey, withArt2d } from '../../../art2d';
import type { Kit } from './kit';

/** Size of the kiosk, metres: the counter faces -x. */
export const KIOSK = { widthM: 1.5, depthM: 1.9, heightM: 2.35, counterY: 1.05 } as const;

/** Size of the tour bus, metres: its nose points to -x, the door on the +z side. */
export const TOUR_BUS = { lengthM: 11.5, widthM: 2.5, heightM: 3.2, doorX: -4.2 } as const;

/** Dona Graça's painted roof board (art2d.ts): teal wood, icons at both ends, empty middle. */
export const KIOSK_BOARD_ART: Art2dKey = 'world-kiosk-board';

const BOARD_PX = ART2D[KIOSK_BOARD_ART];

/**
 * The roof board: metres on the kiosk (as wide as the kiosk is deep, as high as the painting's
 * aspect gives, about 0.36 m) and pixels of its texture (the painting's size).
 */
export const KIOSK_BOARD = {
  widthM: KIOSK.depthM,
  heightM: (KIOSK.depthM * BOARD_PX.height) / BOARD_PX.width,
  widthPx: BOARD_PX.width,
  heightPx: BOARD_PX.height,
} as const;

/** Share of the board's width the text may take: the middle between the painted icons. */
export const KIOSK_BOARD_TEXT_W = 0.66;

/** The board's lettering: the game's display face (fonts.ts), the system font until it loads. */
export function kioskBoardFont(px: number): string {
  return `700 ${px}px "Chakra Petch", system-ui, sans-serif`;
}

/**
 * Paint the kiosk's roof board: the painting (or a dark ground until it loads, or when it
 * fails) and the orange text in the middle.
 */
export function paintKioskBoard(
  g: CanvasRenderingContext2D,
  text: string,
  image: CanvasImageSource | null,
): void {
  const { widthPx: width, heightPx: height } = KIOSK_BOARD;
  if (image) {
    g.drawImage(image, 0, 0, width, height);
  } else {
    g.fillStyle = '#1d2a33';
    g.fillRect(0, 0, width, height);
  }
  g.font = kioskBoardFont(Math.round(height * 0.42));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const maxWidth = width * KIOSK_BOARD_TEXT_W;
  if (image) {
    // A dark edge keeps the orange letters clear of the wood grain.
    g.lineJoin = 'round';
    g.lineWidth = height * 0.05;
    g.strokeStyle = '#0e1f1d';
    g.strokeText(text, width / 2, height / 2 + 2, maxWidth);
  }
  g.fillStyle = '#f7931a';
  g.fillText(text, width / 2, height / 2 + 2, maxWidth);
}

/** Paint a sign board: dark ground, orange text, centred. */
function board(kit: Kit, text: string, width: number, height: number, ground = '#1d2a33') {
  return kit.canvas(width, height, (g) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, width, height);
    g.fillStyle = '#f7931a';
    g.font = `700 ${Math.round(height * 0.46)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, width / 2, height / 2 + 2, width - 24);
  });
}

/** Dona Graça's kiosk: a booth with an orange awning, a counter window and a sign board. */
export function createKiosk(kit: Kit, signText: string): Group {
  const root = new Group();
  root.name = 'arrival-kiosk';
  const { widthM: w, depthM: d, heightM: h, counterY } = KIOSK;
  const wall = kit.material({ color: 0x2f6f73, roughness: 0.7 });
  const trim = kit.material({ color: 0xf2eee4, roughness: 0.6 });
  const orange = kit.material({ color: 0xe8761c, roughness: 0.6, side: DoubleSide });
  const dark = kit.material({ color: 0x20282e, roughness: 0.5 });
  // Back half and the two sides; the front (-x) is open above the counter.
  kit.mesh(root, new BoxGeometry(w * 0.55, h, d), wall, w * 0.225, h / 2, 0);
  kit.mesh(root, new BoxGeometry(w * 0.45, counterY, d), wall, -w * 0.275, counterY / 2, 0);
  for (const side of [-1, 1]) {
    kit.mesh(root, new BoxGeometry(w * 0.45, h - counterY, 0.08), wall, -w * 0.275,
      counterY + (h - counterY) / 2, side * (d / 2 - 0.04));
  }
  kit.mesh(root, new BoxGeometry(w + 0.1, 0.08, d + 0.1), trim, 0, h + 0.04, 0);
  // Counter top and the dark inside.
  kit.mesh(root, new BoxGeometry(0.5, 0.05, d - 0.1), trim, -w / 2 + 0.1, counterY + 0.025, 0);
  kit.mesh(root, new PlaneGeometry(d - 0.16, h - counterY - 0.15).rotateY(-Math.PI / 2), dark,
    -0.05, counterY + (h - counterY) / 2, 0);
  // Awning over the window: a flat sheet 0.7 m out, tilted down to the front.
  const awning = kit.mesh(root, new PlaneGeometry(0.7, d + 0.2).rotateX(-Math.PI / 2), orange,
    -w / 2 - 0.32, h - 0.12, 0);
  awning.rotation.z = 0.35;
  // Sign board on the roof, facing -x: the painted board once it loads, the text over it.
  const sign = KIOSK_BOARD;
  const map = kit.canvas(sign.widthPx, sign.heightPx, (g) => paintKioskBoard(g, signText, null));
  if (map) {
    let painting: CanvasImageSource | null = null;
    const repaint = () => {
      const g = (map.image as HTMLCanvasElement).getContext('2d');
      if (!g) return;
      paintKioskBoard(g, signText, painting);
      map.needsUpdate = true;
    };
    void withArt2d(KIOSK_BOARD_ART, (_url, image) => {
      painting = image;
      repaint();
    });
    // A canvas keeps the face it was painted with: paint again once Chakra Petch is in.
    void globalThis.document?.fonts?.load(kioskBoardFont(80)).then(repaint, () => undefined);
  }
  kit.mesh(root, new PlaneGeometry(sign.widthM, sign.heightM).rotateY(-Math.PI / 2),
    kit.material({ color: 0xffffff, map, roughness: 0.6 }), -w / 2 - 0.01, h + 0.3, 0);
  kit.mesh(root, new BoxGeometry(0.04, 0.4, d + 0.04), dark, -w / 2 + 0.02, h + 0.3, 0);
  // A small card reader and a stack of postcards on the counter.
  kit.mesh(root, new BoxGeometry(0.12, 0.04, 0.18), dark, -w / 2 + 0.2, counterY + 0.07, 0.4);
  kit.mesh(root, new BoxGeometry(0.16, 0.06, 0.11), kit.material({ color: 0xd9c9a0 }),
    -w / 2 + 0.22, counterY + 0.08, -0.45);
  return root;
}

/** The tour bus: a white box with a teal band, dark windows, a door and four wheels. */
export function createTourBus(kit: Kit, sideText: string): Group {
  const root = new Group();
  root.name = 'arrival-tour-bus';
  const { lengthM: l, widthM: w, heightM: h, doorX } = TOUR_BUS;
  const white = kit.material({ color: 0xf1f0ec, roughness: 0.45 });
  const teal = kit.material({ color: 0x1f8a8a, roughness: 0.5 });
  const glass = kit.material({ color: 0x1b2730, roughness: 0.15, metalness: 0.3 });
  const tyre = kit.material({ color: 0x18191b, roughness: 0.9 });
  kit.mesh(root, new BoxGeometry(l, h - 0.45, w), white, 0, 0.45 + (h - 0.45) / 2, 0);
  kit.mesh(root, new BoxGeometry(l + 0.02, 0.32, w + 0.02), teal, 0, 1.05, 0);
  for (const side of [-1, 1]) {
    kit.mesh(root, new BoxGeometry(l - 1.2, 0.95, 0.02), glass, 0.3, 2.2, side * (w / 2 + 0.005));
  }
  kit.mesh(root, new BoxGeometry(0.02, 1.4, w - 0.3), glass, -l / 2 - 0.005, 2.0, 0);
  // Door on the +z side, near the nose.
  kit.mesh(root, new BoxGeometry(1.0, 2.3, 0.03), glass, doorX, 1.6, w / 2 + 0.01);
  const map = board(kit, sideText, 512, 72, '#1f8a8a');
  kit.mesh(root, new PlaneGeometry(4.2, 0.3), kit.material({ color: 0xffffff, map }),
    1.6, 1.05, w / 2 + 0.02);
  for (const x of [-l / 2 + 2.1, l / 2 - 2.4]) {
    for (const side of [-1, 1]) {
      const wheel = kit.mesh(root, new CylinderGeometry(0.5, 0.5, 0.3, 18).rotateX(Math.PI / 2),
        tyre, x, 0.5, side * (w / 2 - 0.12));
      wheel.castShadow = false;
    }
  }
  return root;
}

/** A folding easel of thin wood: the seal sign leans on it at about 1.1 m, facing +z. */
export function createEasel(kit: Kit): Group {
  const root = new Group();
  root.name = 'arrival-sign-easel';
  const wood = kit.material({ color: 0x8a6a45, roughness: 0.85 });
  for (const side of [-1, 1]) {
    const leg = kit.mesh(root, new BoxGeometry(0.03, 1.2, 0.03), wood, side * 0.2, 0.58, 0);
    leg.rotation.z = side * -0.12;
  }
  const back = kit.mesh(root, new BoxGeometry(0.03, 1.15, 0.03), wood, 0, 0.56, -0.2);
  back.rotation.x = 0.35;
  kit.mesh(root, new BoxGeometry(0.5, 0.025, 0.06), wood, 0, 0.9, 0.02);
  return root;
}

/** The painted seat note (`b3-ar-seat-note`); the 3D note is a downscale of the inset's. */
export const SEAT_NOTE_ART: Art2dKey = 'intro-seat-note';

const NOTE_PX = ART2D[SEAT_NOTE_ART];

/** The 3D seat note: metres at the painting's aspect, and its canvas pixels (a downscale). */
export const SEAT_NOTE = {
  widthM: 0.13,
  depthM: (0.13 * NOTE_PX.height) / NOTE_PX.width,
  widthPx: 120,
  heightPx: Math.round((120 * NOTE_PX.height) / NOTE_PX.width),
} as const;

/**
 * Paint the seat note: the painted paper (or plain paper with the code's green stain until it
 * loads, or when it fails) and illegible handwriting strokes on top.
 */
export function paintSeatNote(g: CanvasRenderingContext2D, image: CanvasImageSource | null): void {
  const { widthPx: w, heightPx: h } = SEAT_NOTE;
  if (image) {
    g.drawImage(image, 0, 0, w, h);
  } else {
    g.fillStyle = '#f4f0e6';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(40, 140, 70, 0.75)';
    g.beginPath();
    g.arc(w * 0.84, h * 0.86, w * 0.07, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#2a2f36';
  g.lineWidth = 2.5;
  for (let row = 0; row < 5; row += 1) {
    g.beginPath();
    g.moveTo(w * 0.14, h * (0.2 + row * 0.12));
    g.lineTo(w * (0.84 - row * 0.09), h * (0.2 + row * 0.12));
    g.stroke();
  }
}

/** The note on the scooter seat: a folded paper with a green ink stain. */
export function createSeatNote(kit: Kit): Group {
  const root = new Group();
  root.name = 'arrival-seat-note';
  const note = SEAT_NOTE;
  const paper = kit.canvas(note.widthPx, note.heightPx, (g) => paintSeatNote(g, null));
  if (paper) {
    void withArt2d(SEAT_NOTE_ART, (_url, image) => {
      const g = (paper.image as HTMLCanvasElement).getContext('2d');
      if (!g) return;
      paintSeatNote(g, image);
      paper.needsUpdate = true;
    });
  }
  const mesh = kit.mesh(root, new PlaneGeometry(note.widthM, note.depthM).rotateX(-Math.PI / 2),
    kit.material({ color: 0xffffff, map: paper, roughness: 0.9, side: DoubleSide }));
  mesh.castShadow = false;
  return root;
}
