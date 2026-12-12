/**
 * Zé's chalkboard by the grill (W1 spec 5.1): a sandwich A-frame on the deck whose slate
 * carries the menu of the code in chalk (barbecue.data.ts GRILL_BOARD), both faces alike.
 * The delivered slate b6-mw-grill-board (frame, smudges, doodles of skewer, bread and poncha
 * below the words) is not registered yet: BOARD_ART stays null until its art2d.json row and
 * its credit land, and the plain slate stands in. Without a document (tests) the faces stay
 * plain.
 */
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import type { Art2dKey } from '../../art2d';
import { GRILL_BOARD } from '../../barbecue/barbecue.data';
import { type Area, drawArea, paintedTexture } from '../painted';
import { STAGE, STAGE_BOARD } from './data';

/** The painted slate, once registered ('world-grill-board', 512 x 1024); null paints plain. */
const BOARD_ART: Art2dKey | null = null;

/** The A-frame: face width, length along the slope and how far its feet stand apart, metres. */
export const BOARD = { widthM: 0.6, slopeM: 0.9, spreadM: 0.52 } as const;

/** The slate of the picture without the brown margins above and below it: x, y, w, h. */
const SLATE: Area = [0, 128, 512, 768];

/** Canvas of one face, in the slate's pixels. */
const FACE_PX = [512, 768] as const;

const CHALK = '#f1ede4';
const CHALK_WARM = '#f2c14e';
const GROUPED = new Intl.NumberFormat('en-US');

function chalk(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  colour: string,
  align: CanvasTextAlign,
  weight = 700,
): void {
  g.font = `${weight} ${size}px "Chakra Petch", "Arial Black", Arial, sans-serif`;
  g.fillStyle = colour;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(text, x, y, FACE_PX[0] - 90);
}

/**
 * Paint one face: the slate of the picture (or a plain one), then the menu in chalk across the
 * empty upper part; the picture's doodles of skewer, bread and poncha sit below it.
 */
export function paintGrillBoard(
  g: CanvasRenderingContext2D,
  image: CanvasImageSource | null,
): void {
  const [w, h] = FACE_PX;
  if (image) {
    drawArea(g, image, SLATE, 0, 0, w, h);
  } else {
    g.fillStyle = '#8a5a35';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#25282a';
    g.fillRect(18, 18, w - 36, h - 36);
  }
  chalk(g, GRILL_BOARD.title, w / 2, 92, 52, CHALK, 'center', 900);
  GRILL_BOARD.dishes.forEach((dish, i) => {
    const y = 204 + i * 76;
    chalk(g, dish.name, 52, y, 38, CHALK, 'left');
    chalk(g, GROUPED.format(dish.sats), w - 52, y, 38, CHALK_WARM, 'right');
  });
  const [only, stories] = GRILL_BOARD.footer;
  chalk(g, only, w / 2, 446, 46, CHALK, 'center', 900);
  chalk(g, stories, w / 2, 500, 32, CHALK_WARM, 'center');
}

/**
 * Both faces of the A-frame standing at (x, y, z), its front facing `facing` (0 looks +z,
 * PI / 2 looks +x). Each face is one quad with the whole canvas on it.
 */
export function boardGeometry(x: number, y: number, z: number, facing: number): BufferGeometry {
  const half = BOARD.widthM / 2;
  const foot = BOARD.spreadM / 2;
  const top = Math.sqrt(BOARD.slopeM ** 2 - foot ** 2);
  // Local frame: +z is the front, +x the right seen from the front. Per face: top left, top
  // right, bottom left, bottom right as its viewer sees it.
  const local = [
    [-half, top, 0], [half, top, 0], [-half, 0, foot], [half, 0, foot],
    [half, top, 0], [-half, top, 0], [half, 0, -foot], [-half, 0, -foot],
  ];
  const cos = Math.cos(facing);
  const sin = Math.sin(facing);
  const positions = local.flatMap(([lx, ly, lz]) => [
    x + lx * cos + lz * sin,
    y + ly,
    z - lx * sin + lz * cos,
  ]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1,
    0, 0, 1, 0], 2));
  geometry.setIndex([0, 2, 3, 0, 3, 1, 4, 6, 7, 4, 7, 5]);
  geometry.computeVertexNormals();
  return geometry;
}

/** The board on the deck by the grill, one draw call. */
export function grillBoard(): Mesh {
  const map = paintedTexture(BOARD_ART, FACE_PX[0], FACE_PX[1], paintGrillBoard);
  const material = new MeshStandardMaterial({
    map,
    color: map ? 0xffffff : 0x34383a,
    roughness: 0.92,
  });
  const at = STAGE_BOARD;
  const board = new Mesh(boardGeometry(at.x, STAGE.deckY, at.z, at.facing), material);
  board.name = 'stage:grill-board';
  board.castShadow = true;
  board.receiveShadow = true;
  return board;
}
