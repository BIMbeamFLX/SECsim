/**
 * Painted airport textures (ORDERS-b3.md E1): the Arrivals fascia, the belt sign, the welcome
 * poster, the bank's lightbox and the tour bus band. Each canvas has its picture's pixels (the
 * tour band twice as wide, as ordered) and is painted twice: now in today's code look, and again
 * once the picture has loaded, with the game's words set into the picture's empty field. When the
 * picture fails the code look stays.
 */
import type { Texture } from 'three';
import { ART2D, type Art2dKey, withArt2d } from '../../../art2d';
import type { Kit } from './kit';

/** Paints one canvas of `width` x `height`: with the picture, or null for the code look. */
export type SignPaint = (g: CanvasRenderingContext2D, image: CanvasImageSource | null) => void;

/** The airport pictures by slot. */
export const AIRPORT_ART = {
  arrivals: 'airport-arrivals',
  belt: 'airport-belt',
  welcome: 'airport-welcome',
  bank: 'airport-bank-lightbox',
  tour: 'airport-tour-band',
} as const satisfies Record<string, Art2dKey>;

/** Canvas pixels of a slot: the picture's size. */
export function artSize(key: Art2dKey): { width: number; height: number } {
  return { width: ART2D[key].width, height: ART2D[key].height };
}

/**
 * The tour band's canvas: as wide as the bus band's 14 : 1 needs. The order paints the band at
 * 1024x144 for the game to stretch twice as wide; the camera pictogram at its left is drawn at its
 * own aspect and only the plain band with its wave is stretched.
 */
export const TOUR_CANVAS = { width: 2016, height: 144 } as const;

/** The camera pictogram's share of the tour band picture, in its pixels (kept unstretched). */
export const TOUR_PICTOGRAM_W = 92;

/**
 * A canvas texture of `width` x `height` painted plain now and again with the picture of `key`
 * once it has loaded. Null where no 2D canvas exists (tests).
 */
export function paintedCanvas(
  kit: Kit,
  key: Art2dKey,
  width: number,
  height: number,
  paint: SignPaint,
): Texture | null {
  const texture = kit.canvas(width, height, (g) => paint(g, null));
  if (!texture) return null;
  void withArt2d(key, (_url, image) => {
    const g = (texture.image as HTMLCanvasElement).getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, width, height);
    paint(g, image);
    texture.needsUpdate = true;
  });
  return texture;
}

/** Today's code drawing at its own canvas size, scaled into the picture's canvas. */
function scaled(
  g: CanvasRenderingContext2D,
  from: { width: number; height: number },
  to: { width: number; height: number },
  draw: () => void,
): void {
  g.save();
  g.scale(to.width / from.width, to.height / from.height);
  draw();
  g.restore();
}

/** The Arrivals fascia: landing-aircraft pictogram at the left, a rule below, the word right. */
export function paintArrivals(text: string): SignPaint {
  const size = artSize(AIRPORT_ART.arrivals);
  return (g, image) => {
    if (image) {
      g.drawImage(image, 0, 0, size.width, size.height);
      g.fillStyle = '#ffffff';
      g.font = '600 112px system-ui, sans-serif';
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      // The empty field: right of the pictogram, above the rule at y 165.
      g.fillText(text, 270, 92, size.width - 270 - 40);
      return;
    }
    scaled(g, { width: 1024, height: 192 }, size, () => {
      g.fillStyle = '#23272d';
      g.fillRect(0, 0, 1024, 192);
      g.fillStyle = '#ffffff';
      g.font = '600 104px system-ui, sans-serif';
      g.textBaseline = 'middle';
      g.fillText(text, 250, 100);
      g.save();
      g.translate(130, 96);
      g.rotate(0.45);
      g.beginPath();
      g.moveTo(-62, 0);
      g.lineTo(56, 0);
      g.lineTo(70, 8);
      g.lineTo(56, 16);
      g.lineTo(-62, 12);
      g.closePath();
      g.fill();
      g.fillRect(-10, -48, 22, 60);
      g.fillRect(-10, 12, 22, 58);
      g.fillRect(-60, -18, 12, 34);
      g.restore();
      g.fillRect(40, 168, 180, 8);
    });
  };
}

/** The empty number box of the belt sign, in its pixels: x, y, width, height. */
export const BELT_BOX_PX = [226, 101, 120, 126] as const;

/** The belt sign: suitcase pictogram, the belt number in its box, the word beside it. */
export function paintBelt(number: string, word: string): SignPaint {
  const size = artSize(AIRPORT_ART.belt);
  return (g, image) => {
    if (image) {
      g.drawImage(image, 0, 0, size.width, size.height);
      const [x, y, width, height] = BELT_BOX_PX;
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      g.fillStyle = '#f7c948';
      g.font = '700 104px system-ui, sans-serif';
      g.fillText(number, x + width / 2, y + height / 2 + 4, width - 16);
      g.textAlign = 'left';
      g.fillStyle = '#ffffff';
      g.font = '500 100px system-ui, sans-serif';
      const left = x + width + 44;
      g.fillText(word, left, y + height / 2 + 4, size.width - left - 30);
      return;
    }
    scaled(g, { width: 512, height: 160 }, size, () => {
      g.fillStyle = '#23272d';
      g.fillRect(0, 0, 512, 160);
      g.fillStyle = '#f7c948';
      g.font = '700 92px system-ui, sans-serif';
      g.textBaseline = 'middle';
      g.fillText(number, 40, 84);
      g.fillStyle = '#ffffff';
      g.font = '500 52px system-ui, sans-serif';
      g.fillText(word, 140, 84);
    });
  };
}

/** Height of the welcome poster's dark headline band, in its pixels. */
export const WELCOME_BAND_H = 162;

/** The welcome poster: Funchal bay, the headline in the dark band across its top. */
export function paintWelcome(text: string): SignPaint {
  const size = artSize(AIRPORT_ART.welcome);
  return (g, image) => {
    if (image) {
      g.drawImage(image, 0, 0, size.width, size.height);
      g.fillStyle = '#ffffff';
      g.font = '700 108px system-ui, sans-serif';
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.fillText(text, 72, WELCOME_BAND_H / 2 + 4, size.width - 144);
      return;
    }
    scaled(g, { width: 1024, height: 512 }, size, () => {
      const sky = g.createLinearGradient(0, 0, 0, 512);
      sky.addColorStop(0, '#5e9fd6');
      sky.addColorStop(0.55, '#bfe0f2');
      g.fillStyle = sky;
      g.fillRect(0, 0, 1024, 512);
      // Mountains behind the bay, the sea, a white town on the slope.
      g.fillStyle = '#2f6b3f';
      g.beginPath();
      g.moveTo(0, 330);
      for (let x = 0; x <= 1024; x += 64) g.lineTo(x, 210 + 70 * Math.sin(x / 150) + (x % 128));
      g.lineTo(1024, 512);
      g.lineTo(0, 512);
      g.fill();
      g.fillStyle = '#1f5f8f';
      g.fillRect(0, 390, 1024, 122);
      g.fillStyle = '#f4efe4';
      for (let i = 0; i < 70; i += 1) {
        g.fillRect(80 + ((i * 131) % 860), 300 + ((i * 47) % 80), 10, 7);
      }
      g.fillStyle = 'rgba(20,24,28,0.55)';
      g.fillRect(0, 0, 1024, 120);
      g.fillStyle = '#ffffff';
      g.font = '700 76px system-ui, sans-serif';
      g.textBaseline = 'middle';
      g.fillText(text, 48, 62);
    });
  };
}

/** Top of the bank lightbox's empty lower third, in its pixels. */
export const BANK_FIELD_Y = 1060;

/**
 * The bank's back-lit advertisement: bowler over an hourglass, the bank name and its line in
 * the empty lower third. A bank item: grey only, no orange (the code look lost its orange bar).
 */
export function paintBankAd(name: string, line: string): SignPaint {
  const size = artSize(AIRPORT_ART.bank);
  return (g, image) => {
    g.textAlign = 'center';
    if (image) {
      g.drawImage(image, 0, 0, size.width, size.height);
      g.fillStyle = '#26282b';
      g.font = '700 92px system-ui, sans-serif';
      g.fillText(name, size.width / 2, BANK_FIELD_Y + 150, size.width - 120);
      g.fillStyle = '#3a3c40';
      g.font = '400 66px system-ui, sans-serif';
      g.fillText(line, size.width / 2, BANK_FIELD_Y + 280, size.width - 120);
      return;
    }
    scaled(g, { width: 512, height: 768 }, size, () => {
      g.fillStyle = '#d9d6cf';
      g.fillRect(0, 0, 512, 768);
      // A grey bowler and an hourglass: the bank's signs since chapter 1.
      g.fillStyle = '#4a4c50';
      g.beginPath();
      g.ellipse(256, 300, 150, 26, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(256, 250, 96, 92, 0, Math.PI, 0);
      g.fill();
      g.fillStyle = '#26282b';
      g.fillRect(160, 270, 192, 14);
      g.font = '700 44px system-ui, sans-serif';
      g.fillText(name, 256, 470, 480);
      g.font = '400 34px system-ui, sans-serif';
      g.fillText(line, 256, 540, 480);
    });
  };
}

/**
 * The tour bus band: the camera pictogram at its own aspect, the band and its wave stretched to
 * the bus band's length, the operator's words above the wave.
 */
export function paintTourBand(text: string): SignPaint {
  const file = artSize(AIRPORT_ART.tour);
  const { width, height } = TOUR_CANVAS;
  return (g, image) => {
    if (image) {
      const p = TOUR_PICTOGRAM_W;
      g.drawImage(image, 0, 0, p, file.height, 0, 0, p, height);
      g.drawImage(image, p, 0, file.width - p, file.height, p, 0, width - p, height);
      g.fillStyle = '#ffffff';
      g.font = '700 50px system-ui, sans-serif';
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      // Above the wave (y 75 to 100), clear of the pictogram.
      g.fillText(text, (p + width) / 2, 40, width - p - 80);
      return;
    }
    scaled(g, { width: 512, height: 72 }, { width, height }, () => {
      g.fillStyle = '#1f8a8a';
      g.fillRect(0, 0, 512, 72);
      g.fillStyle = '#f7931a';
      g.font = `700 ${Math.round(72 * 0.46)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 256, 38, 512 - 24);
    });
  };
}
