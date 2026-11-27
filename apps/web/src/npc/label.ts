import { CanvasTexture, LinearFilter, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import { UI_FONT_STACK } from '../fonts';

/** Look of a text sprite. */
export interface TextStyle {
  /** Height of one text line in the world, metres. */
  lineHeightM: number;
  color: string;
  background: string;
  /** Widest line before wrapping, in characters. */
  maxChars: number;
}

/** A camera-facing text panel whose lower edge sits at its position. */
export interface TextSprite {
  readonly sprite: Sprite;
  /** Redraw with new text. */
  setText(text: string): void;
  dispose(): void;
}

const FONT_PX = 44;
const PAD_PX = 18;
const FONT = `600 ${FONT_PX}px ${UI_FONT_STACK}`;

/** Break text into lines of at most maxChars characters at word boundaries. */
export function wrapText(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter((part) => part !== '')) {
    if (line !== '' && line.length + 1 + word.length > maxChars) {
      lines.push(line);
      line = word;
    } else line = line === '' ? word : `${line} ${word}`;
  }
  if (line !== '') lines.push(line);
  return lines;
}

/**
 * Create a text sprite; it is drawn unlit and without tone mapping so it stays legible.
 * Depth-tested: walls and buildings hide name tags and speech bubbles.
 */
export function createTextSprite(text: string, style: TextStyle): TextSprite {
  const canvas = document.createElement('canvas');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  const material = new SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const sprite = new Sprite(material);
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 10;

  function setText(next: string): void {
    const lines = wrapText(next, style.maxChars);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.font = FONT;
    const textWidth = Math.max(1, ...lines.map((line) => context.measureText(line).width));
    const lineHeight = FONT_PX * 1.25;
    canvas.width = Math.ceil(textWidth + PAD_PX * 2);
    canvas.height = Math.ceil(Math.max(lines.length, 1) * lineHeight + PAD_PX * 2);
    context.font = FONT;
    context.fillStyle = style.background;
    context.beginPath();
    context.roundRect(0, 0, canvas.width, canvas.height, PAD_PX);
    context.fill();
    context.fillStyle = style.color;
    context.textBaseline = 'middle';
    context.textAlign = 'center';
    lines.forEach((line, i) => {
      context.fillText(line, canvas.width / 2, PAD_PX + lineHeight * (i + 0.5));
    });
    // The GPU texture has a fixed size; drop it so the resized canvas is uploaded afresh.
    texture.dispose();
    texture.needsUpdate = true;
    const metresPerPx = style.lineHeightM / lineHeight;
    sprite.scale.set(canvas.width * metresPerPx, canvas.height * metresPerPx, 1);
  }
  setText(text);

  return {
    sprite,
    setText,
    dispose(): void {
      sprite.removeFromParent();
      texture.dispose();
      material.dispose();
    },
  };
}
