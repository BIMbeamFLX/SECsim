import {
  Group, Mesh, MeshStandardMaterial, type Scene, Sprite, SpriteMaterial, SRGBColorSpace, Texture,
} from 'three';
import { type Art2dKey, withArt2d } from '../art2d';
import { ASSET_BASE, BUILDER_FILE } from '../assets';
import { NPCS } from '../npc/data';
import { mountRosterFigure, type RosterId } from '../npc/rosterFigures';
import { makeCastIllustration } from '../npc/castIllustration';
import { addStoryFigure } from '../npc/storyFigures';
import { createAnimator } from '../player/avatar/animator';
import { loadCharacterModel } from '../player/avatar/model';

/**
 * The Builder's painted full body (`b3-builder-body`, 512x1024): feet on the bottom margin, the
 * figure from row 41 to row 983. It stands in the week 1 rooms while the model loads.
 */
export const BUILDER_BODY_ART: Art2dKey = 'rooms-builder-body';
/** Rows of the figure in the 1024 px picture: top of the hood, soles. */
export const BUILDER_BODY_ROWS = { top: 41, feet: 983, height: 1024 } as const;

/** A sprite of the painted body, feet on the floor, the figure `heightM` tall, unstretched. */
export function paintedBuilder(image: HTMLImageElement, heightM: number): { object: Sprite; dispose(): void } {
  const texture = new Texture(image);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  const material = new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false });
  const object = new Sprite(material);
  object.name = 'cast-illustration:builder-body';
  const rows = BUILDER_BODY_ROWS;
  object.center.set(0.5, (rows.height - rows.feet) / rows.height);
  const pictureM = (heightM * rows.height) / (rows.feet - rows.top);
  object.scale.set((pictureM * image.naturalWidth) / image.naturalHeight, pictureM, 1);
  return { object, dispose() { object.removeFromParent(); material.dispose(); texture.dispose(); } };
}

/**
 * Use the open-world Builder in the cutaway. While its model loads the painted full body stands
 * in; where that picture fails, the bundled illustration of the same character.
 */
export function loadInteriorPlayer(player: Group, draw: () => void) {
  let fallback: { object: Sprite; dispose(): void } | null = null;
  let modelIn = false;
  void withArt2d(BUILDER_BODY_ART, (_url, image) => {
    if (closed || modelIn) return;
    fallback = paintedBuilder(image, 1.73);
    player.add(fallback.object);
    draw();
  }).then((painted) => {
    if (painted || closed || modelIn) return;
    fallback = makeCastIllustration('builder', 1.73, 1, draw);
    if (fallback) player.add(fallback.object);
  });
  let closed = false;
  let loaded: Awaited<ReturnType<typeof loadCharacterModel>> | undefined;
  let motion: ReturnType<typeof createAnimator> | undefined;
  void loadCharacterModel(ASSET_BASE + BUILDER_FILE, 1.73).then(model => {
    if (closed) { model.dispose(); return; }
    loaded = model; motion = createAnimator(model); motion.update(.016, 0);
    modelIn = true;
    player.add(model.object); fallback?.dispose(); draw();
  }, () => { /* The bundled Builder drawing remains in the room. */ });
  return {
    step(dt: number, speed: number) { motion?.update(dt, speed); },
    dispose() { closed = true; fallback?.dispose(); motion?.dispose(); loaded?.dispose(); },
  };
}

const HOSTS: Record<string, readonly RosterId[]> = {
  'old-town-flat': ['franchovy', 'brainorb'],
  'window-sensors': ['bitblitboi'],
  'window-blackout': ['bitblitboi'],
  'tube-post': ['brainorb'],
  'harbour-card-table': ['franchovy'],
  'firmware-workbench': ['shadrach'],
  'cowork-server-room': ['saltmonster'],
  'harbour-engine-room': ['honeybadger'],
  'parcel-bench': ['bitblitboi', 'shadrach'],
  'harbour-drop': ['shadrach'],
};

/** Load only the hosts of the visited room; retain the resting pose between redraws. */
export function addInteriorCast(scene: Scene, id: string, draw: () => void) {
  const cast = new Group();
  scene.add(cast);
  let closed = false;
  const release: (() => void)[] = [];
  function storyFigure(name: Parameters<typeof addStoryFigure>[1], x: number, y: number, z: number, yaw: number) {
    const figure = addStoryFigure(cast, name, x, y, z, yaw, draw);
    release.push(() => figure.traverse(child => {
      if (!(child instanceof Mesh)) return;
      child.geometry.dispose();
      for (const mat of Array.isArray(child.material) ? child.material : [child.material]) {
        if (mat instanceof MeshStandardMaterial) mat.map?.dispose();
        mat.dispose();
      }
    }));
    return figure;
  }
  let maxi: Group | undefined;
  if (id === 'avo-kitchen' || id === 'avo-balcony') {
    storyFigure('avo', .15, 0, -1.19, .35);
    maxi = storyFigure('maxi', 2.79, 0, -1.08, -.22);
  }
  if (id === 'tube-post') storyFigure('racoodni', 2.76, .63, -.84, -.4);
  if (id === 'avo-kitchen' || id === 'dawn-courtyard')
    void loadCharacterModel(ASSET_BASE + 'assets/models/cowork-tech/cat/lod0.glb', .30)
      .then(cat => {
        if (closed) { cat.dispose(); return; }
        cat.object.rotation.y = .70;
        if (id === 'dawn-courtyard') cat.object.position.set(-1.92, .924, -1.30);
        else cat.object.position.set(-2.14, .898, -1.53);
        cast.add(cat.object); release.push(() => cat.dispose()); draw();
      }, () => { /* Local model pack is optional. */ });
  (HOSTS[id] ?? []).forEach((name, i) => {
    const npc = NPCS.find(member => member.id === name);
    release.push(mountRosterFigure(cast, {
      id: name, x: i === 0 ? .04 : 2.75, y: npc?.hoverM ?? 0, z: -1.02,
      heightM: npc?.heightM ?? 1.68, maxWidthM: 1, yaw: (i ? -.75 : -.32) + (npc?.modelYawRad ?? 0),
    }, draw));
  });
  if (id === 'courier-hatch') release.push(mountRosterFigure(cast, {
    id: 'handpacker', x: .03, y: 0, z: -1.04, heightM: 1.65, maxWidthM: 1,
    handstand: true, yaw: -.31,
  }, draw));
  return {
    lookAtAvo() { if (maxi) maxi.rotation.y = -1.03; },
    dispose() {
      closed = true; cast.removeFromParent();
      for (const dispose of release) dispose();
    },
  };
}
