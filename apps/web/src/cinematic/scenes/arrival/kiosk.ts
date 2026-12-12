/**
 * Props of the arrival v3 forecourt (docs/ARRIVAL-V3.md 3.1), built in code: Dona Graça's kiosk
 * ("SATS · STAMPS · SIM CARDS", an invented local business), the tour bus that swallows a
 * cruise group (invented, no real operator), the easel the seal sign leans on (nobody holds
 * it) and the paper note on the scooter seat. Frame of each prop: y = 0 on the paving.
 */
import { BoxGeometry, CylinderGeometry, DoubleSide, Group, PlaneGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeStaticMeshes } from './merge';
import { ART2D, type Art2dKey, withArt2d } from '../../../art2d';
import { AIRPORT_ART, paintedCanvas, paintTourBand, TOUR_CANVAS } from './airport-art';
import type { Kit } from './kit';

/** Size of the kiosk, metres: the counter faces -x. */
export const KIOSK = { widthM: 1.5, depthM: 1.9, heightM: 2.35, counterY: 1.05 } as const;

/** Size of the tour bus, metres: its nose points to -x, the door on the kerb (-z) side. */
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
    -0.08, counterY + (h - counterY) / 2, 0);
  // Linen stripes, folded valance and box frame inset around the service window.
  const front = -w / 2;
  const stripe = (d + 0.2) / 11;
  for (let i = -5; i <= 5; i++) {
    const cloth = i % 2 ? orange : trim;
    kit.mesh(root, new BoxGeometry(0.7, 0.018, stripe), cloth,
      front - 0.32, h - 0.12, i * stripe).rotation.z = 0.35;
    kit.mesh(root, new BoxGeometry(0.018, 0.09, stripe), cloth,
      front - 0.647, h - 0.28, i * stripe);
  }
  for (const side of [-1, 1]) {
    kit.mesh(root, new BoxGeometry(0.06, h, 0.075), trim, front, h / 2,
      side * (d / 2 - 0.04));
    kit.mesh(root, new BoxGeometry(0.04, 0.04, 0.7), trim, front - 0.31, h - 0.22,
      side * (d / 2 - 0.08)).rotation.y = Math.PI / 2;
  }
  for (let i = 1; i <= 7; i++) {
    kit.mesh(root, new BoxGeometry(0.016, 0.012, d - 0.15), dark, front, i * 0.13, 0);
  }
  // Stamp packs in partitioned shelves behind the counter. Keep the middle clear.
  for (const side of [-1, 1]) {
    for (const y of [1.25, 1.55, 1.85]) {
      kit.mesh(root, new BoxGeometry(0.15, 0.03, 0.39), trim, -0.15, y, side * 0.655);
      for (let i = -1; i <= 1; i++) {
        const pack = i === 0 ? orange : wall;
        kit.mesh(root, new BoxGeometry(0.06, 0.16, 0.095), pack,
          -0.14, y + 0.095, side * 0.655 + i * 0.12);
        kit.mesh(root, new BoxGeometry(0.005, 0.06, 0.072), trim,
          -0.171, y + 0.1, side * 0.655 + i * 0.12);
      }
    }
  }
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
  mergeStaticMeshes(root, (geometry) => kit.track(geometry));
  return root;
}

/** The bus pulls away from camera, so the rear window and tail lamps get the detail. */
export function createTourBus(kit: Kit, sideText: string): Group {
  const root = new Group();
  root.name = 'arrival-tour-bus';
  const { lengthM: l, widthM: w, heightM: h, doorX } = TOUR_BUS;
  const white = kit.material({ color: 0xf1f0ec, roughness: 0.45 });
  const teal = kit.material({ color: 0x1f8a8a, roughness: 0.5 });
  const glass = kit.material({ color: 0x1b2730, roughness: 0.15, metalness: 0.3 });
  const tyre = kit.material({ color: 0x18191b, roughness: 0.9 });
  kit.mesh(root, new RoundedBoxGeometry(l, h - 0.45, w, 2, 0.15), white,
    0, 0.45 + (h - 0.45) / 2, 0);
  const lamps = kit.material({ color: 0xbb2415, emissive: 0xd43512, emissiveIntensity: 0.65 });
  kit.mesh(root, new BoxGeometry(0.03, 1.1, w - 0.3), glass, l / 2, 2.18, 0);
  kit.mesh(root, new BoxGeometry(0.045, 0.18, w - 0.3), tyre, l / 2, 0.61, 0);
  for (let i = 0; i < 5; i++) {
    kit.mesh(root, new BoxGeometry(0.025, 0.028, 1.34), glass, l / 2, 1.26 + 0.056 * i, 0);
  }
  for (const side of [-1, 1]) {
    kit.mesh(root, new BoxGeometry(0.045, 0.62, 0.15), lamps, l / 2, 1.06, side * 1.01);
    for (let i = -3; i <= 4; i++) {
      kit.mesh(root, new BoxGeometry(0.055, 0.98, 0.024), tyre,
        i * 1.18, 2.2, side * (w / 2 + 0.014));
    }
  }
  kit.mesh(root, new BoxGeometry(l + 0.02, 0.32, w + 0.02), teal, 0, 1.05, 0);
  for (const side of [-1, 1]) {
    kit.mesh(root, new BoxGeometry(l - 1.2, 0.95, 0.02), glass, 0.3, 2.2, side * (w / 2 + 0.005));
  }
  kit.mesh(root, new BoxGeometry(0.02, 1.4, w - 0.3), glass, -l / 2 - 0.005, 2.0, 0);
  // The three passengers approach from -z.
  kit.mesh(root, new BoxGeometry(1.0, 2.3, 0.04), glass, doorX, 1.6, -w / 2 - 0.012);
  kit.mesh(root, new BoxGeometry(0.045, 2.3, 0.04), tyre, doorX, 1.6, -w / 2 - 0.02);
  const map = paintedCanvas(kit, AIRPORT_ART.tour, TOUR_CANVAS.width, TOUR_CANVAS.height,
    paintTourBand(sideText));
  const lettering = kit.material({ color: 0xffffff, map });
  for (const side of [-1, 1]) {
    kit.mesh(root, new PlaneGeometry(4.2, 0.3), lettering, 1.6, 1.05,
      side * (w / 2 + 0.02)).rotation.y = side < 0 ? Math.PI : 0;
  }
  for (const x of [-l / 2 + 2.1, l / 2 - 2.4]) {
    for (const side of [-1, 1]) {
      const wheel = kit.mesh(root, new CylinderGeometry(0.5, 0.5, 0.3, 18).rotateX(Math.PI / 2),
        tyre, x, 0.5, side * (w / 2 - 0.12));
      wheel.castShadow = false;
      kit.mesh(root, new CylinderGeometry(0.28, 0.28, 0.05, 16).rotateX(Math.PI / 2),
        white, x, 0.5, side * (w / 2 + 0.04));
      kit.mesh(root, new CylinderGeometry(0.13, 0.13, 0.04, 12).rotateX(Math.PI / 2),
        glass, x, 0.5, side * (w / 2 + 0.065));
    }
  }
  mergeStaticMeshes(root, (geometry) => kit.track(geometry));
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
