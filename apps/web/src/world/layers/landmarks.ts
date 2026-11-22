/**
 * Landmarks: the hand-built places that must read as themselves, the coworking (place 2) and
 * Barreirinha with the Igreja do Socorro (place 5). Their footprints replace the OSM buildings
 * (`landmarks/sites.ts`); this layer draws them with a near and a far detail level.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  Vector3,
  type CanvasTexture,
  type Material,
} from 'three';
import type { Quality } from '../../config';
import { getTextureSet, type TextureSet } from '../../render/textures';
import type { Layer, WorldContext } from '../context';
import type { WorldLocation } from '../format';
import { buildBarreirinha, CROSS } from './landmarks/barreirinha';
import { buildCowork, pergolaTop } from './landmarks/cowork';
import { createCoworkTech, type CoworkTech } from './landmarks/coworkTech';
import type { Detail } from './landmarks/facade';
import type { GroundAt } from './landmarks/furniture';
import { MeshBuilder, PARTS, type Part, type TileSizes } from './landmarks/geometry';
import { createSignTexture } from './landmarks/signs';
import { activeSites, COWORK, BARREIRINHA, type LandmarkSite } from './landmarks/sites';

/** The texture sets are looked up again this often: files replace generated pixels, seconds. */
const TEXTURE_REFRESH_S = 1;
/** The near mesh hands over to the far mesh at lod.nearM times this, with hysteresis. */
const NEAR_ENTER = 1.0;
const NEAR_LEAVE = 1.1;
/**
 * Warm light over the courtyard or terrace of the nearest site at night, candela. Kept low:
 * the town light already lifts the night, this only warms the place.
 */
export const SITE_LIGHT_CD = 25;
/** Reach of the site light, metres. */
const SITE_LIGHT_RANGE_M = 30;

/** Point lights the layer adds for these places: one pooled light if any site is active. */
export function landmarkPointLights(locations: readonly WorldLocation[]): number {
  return activeSites(locations).length > 0 ? 1 : 0;
}

/** Parts that cast shadows. */
const SHADOW_PARTS: ReadonlySet<Part> = new Set(['wall', 'stone', 'roof', 'paint']);

/** Detail of the near mesh per quality tier. */
export function nearDetail(quality: Quality): Detail {
  return quality === 'low' ? 'lite' : 'full';
}

/** Share of night, 0 by day and 1 in the dark, from the daylight level. */
export function nightShare(daylight: number): number {
  return 1 - MathUtils.smoothstep(daylight, 0.08, 0.55);
}

/** Build one site at one detail level. */
export function buildSite(
  site: LandmarkSite,
  groundAt: GroundAt,
  detail: Detail,
  tiles: TileSizes = {},
): MeshBuilder {
  const builder = new MeshBuilder(tiles);
  if (site.id === 'cowork') buildCowork(builder, groundAt, detail);
  else buildBarreirinha(builder, groundAt, detail);
  return builder;
}

/** Centre of a site on the ground. */
function siteCentre(site: LandmarkSite, groundAt: GroundAt): Vector3 {
  let x = 0;
  let z = 0;
  let n = 0;
  for (const footprint of site.footprints) {
    for (const [px, pz] of footprint.ring) {
      x += px;
      z += pz;
      n += 1;
    }
  }
  x /= n;
  z /= n;
  return new Vector3(x, groundAt(x, z), z);
}

function textureSet(names: readonly string[], quality: Quality): TextureSet | null {
  for (const name of names) {
    try {
      return getTextureSet(name, quality);
    } catch {
      continue;
    }
  }
  return null;
}

/** Texture sets of the textured parts; null where the registry knows none. */
type PartTextures = Partial<Record<Part, TextureSet | null>>;

function partTextures(quality: Quality): PartTextures {
  return {
    wall: textureSet(['plaster'], quality),
    stone: textureSet(['stone_wall', 'basalt_rock', 'cobble_basalt'], quality),
    roof: textureSet(['roof_tile'], quality),
    paving: textureSet(['calcada', 'cobble_basalt'], quality),
  };
}

/** Let the emissive colour follow the vertex colour, so each bulb and window glows in its own. */
function emissiveFromVertexColour(material: MeshStandardMaterial, glass = false): void {
  material.onBeforeCompile = (shader): void => {
    let fragment = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;',
    );
    // Glass: the vertex colour tints only the glow, the pane stays dark glass by day.
    if (glass) fragment = fragment.replace('#include <color_fragment>', '');
    shader.fragmentShader = fragment;
  };
  material.customProgramCacheKey = (): string => (glass ? 'landmark-glass' : 'landmark-glow');
}

function createMaterials(sets: PartTextures, signs: CanvasTexture | null):
  Record<Part, MeshStandardMaterial> {
  const textured = (part: Part, roughness: number): MeshStandardMaterial => {
    const set = sets[part];
    return new MeshStandardMaterial({
      vertexColors: true,
      roughness,
      map: set?.map ?? null,
      normalMap: set?.normalMap ?? null,
    });
  };
  const paving = textured('paving', 0.9);
  paving.polygonOffset = true;
  paving.polygonOffsetFactor = -2;
  paving.polygonOffsetUnits = -8;
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  paint.polygonOffset = true;
  paint.polygonOffsetFactor = -1;
  paint.polygonOffsetUnits = -6;
  const lit = new MeshStandardMaterial({
    vertexColors: true,
    color: 0x2a3640,
    roughness: 0.12,
    metalness: 0.45,
    emissive: 0xffffff,
    emissiveIntensity: 0,
  });
  emissiveFromVertexColour(lit, true);
  const glow = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.4,
    emissive: 0xffffff,
    emissiveIntensity: 0.1,
  });
  emissiveFromVertexColour(glow);
  const sign = new MeshStandardMaterial({
    roughness: 0.55,
    map: signs,
    emissiveMap: signs,
    emissive: signs ? 0xffffff : 0x000000,
    emissiveIntensity: 0.05,
  });
  const materials: Record<Part, MeshStandardMaterial> = {
    wall: textured('wall', 0.92),
    stone: textured('stone', 0.85),
    roof: textured('roof', 0.8),
    paving,
    paint,
    glass: new MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.45 }),
    lit,
    glow,
    sign,
  };
  for (const [part, material] of Object.entries(materials)) material.name = `landmark-${part}`;
  return materials;
}

/** One mesh per non-empty part. */
function meshesOf(builder: MeshBuilder, materials: Record<Part, Material>, name: string): Group {
  const group = new Group();
  group.name = name;
  for (const part of PARTS) {
    if (builder.triangles(part) === 0) continue;
    const arrays = builder.arrays(part);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(arrays.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(arrays.normals), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(arrays.uvs), 2));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(arrays.colors), 3));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, materials[part]);
    mesh.name = `${name}-${part}`;
    mesh.castShadow = SHADOW_PARTS.has(part);
    mesh.receiveShadow = part !== 'glow' && part !== 'lit';
    group.add(mesh);
  }
  return group;
}

/** Where the night light of a site hangs: over the courtyard, or over the terrace. */
function lightSpot(site: LandmarkSite, groundAt: GroundAt): Vector3 {
  if (site.id === 'cowork') return new Vector3(163, pergolaTop(groundAt) - 0.6, 733.5);
  const { x0, x1, z0, z1 } = BARREIRINHA.terrace;
  const x = (x0 + x1) / 2;
  const z = (z0 + z1) / 2 - 3;
  return new Vector3(x, groundAt(x, z) + 5.5, z);
}

interface SiteState {
  site: LandmarkSite;
  centre: Vector3;
  light: Vector3;
  near: Group;
  far: Group;
  nearShown: boolean;
  triangles: { near: number; far: number };
}

/** Thin solids the figure should not walk through, as boxes: [x0, y0, z0, x1, y1, z1]. */
type SolidBox = readonly [number, number, number, number, number, number];

function siteSolids(site: LandmarkSite, groundAt: GroundAt): SolidBox[] {
  if (site.id === 'cowork') {
    const top = pergolaTop(groundAt);
    const { x0, x1, z0, z1 } = COWORK.pergola;
    const g = (x: number, z: number): number => groundAt(x, z);
    return [
      // Pergola roof: keeps the follow camera under it instead of on top of the vines.
      [x0, top - 0.3, z0, x1, top + 0.4, z1],
      [148.4, g(149.5, 742) - 0.3, 741.4, 150.6, g(149.5, 742) + 1.0, 742.8],
      [152, g(156, 734.6) - 0.3, 733.6, 160, g(156, 734.6) + 0.78, 735.6],
      [152, g(156, 738.6) - 0.3, 737.6, 160, g(156, 738.6) + 0.78, 739.6],
    ];
  }
  const { x0, x1, z1 } = BARREIRINHA.terrace;
  const y = Math.min(groundAt(x0, z1), groundAt(x1, z1));
  const cy = groundAt(CROSS.x, CROSS.z);
  return [
    [x0, y - 0.5, z1 - 0.38, x1, y + 1.0, z1 + 0.12],
    [CROSS.x - 1.1, cy - 0.3, CROSS.z - 1.1, CROSS.x + 1.1, cy + 3.0, CROSS.z + 1.1],
  ];
}

/** Create the landmarks layer. */
export function createLandmarksLayer(): Layer {
  let root: Group | null = null;
  let materials: Record<Part, MeshStandardMaterial> | null = null;
  let signs: CanvasTexture | null = null;
  let states: SiteState[] = [];
  let quality: Quality = 'medium';
  let sinceRefresh = 0;
  let removeColliders: (() => void) | null = null;
  /** Tech and barbecue models in the coworking courtyard (landmarks/coworkTech.ts). */
  let tech: CoworkTech | null = null;
  /**
   * One light for all sites, moved to the nearest. It stays in the scene with intensity 0 by
   * day, so the light count and thus every shader program stay the same.
   */
  let light: PointLight | null = null;

  /** Point the textured materials at the current images of their sets. */
  function refreshTextures(): void {
    if (!materials) return;
    const sets = partTextures(quality);
    for (const part of ['wall', 'stone', 'roof', 'paving'] as const) {
      const set = sets[part];
      const material = materials[part];
      if (!set) continue;
      if (material.map !== set.map || material.normalMap !== set.normalMap) {
        material.map = set.map;
        material.normalMap = set.normalMap;
        material.needsUpdate = true;
      }
    }
  }

  return {
    name: 'landmarks',
    async init(ctx: WorldContext): Promise<void> {
      root = new Group();
      root.name = 'landmarks';
      quality = ctx.quality;
      const sites = activeSites(ctx.data.locations);
      if (sites.length > 0) {
        const sets = partTextures(quality);
        const tiles: TileSizes = {};
        for (const part of ['wall', 'stone', 'roof', 'paving'] as const) {
          const set = sets[part];
          if (set) tiles[part] = set.repeatMeters;
        }
        signs = createSignTexture();
        materials = createMaterials(sets, signs);
        const groundAt = ctx.heightAt;
        const detail = nearDetail(quality);
        const { rapier, world } = ctx.physics;
        const colliders: ReturnType<typeof world.createCollider>[] = [];
        for (const site of sites) {
          const nearBuilder = buildSite(site, groundAt, detail, tiles);
          const farBuilder = buildSite(site, groundAt, 'far', tiles);
          const near = meshesOf(nearBuilder, materials, `landmarks-${site.id}-near`);
          const far = meshesOf(farBuilder, materials, `landmarks-${site.id}-far`);
          far.visible = false;
          root.add(near, far);
          states.push({
            site,
            centre: siteCentre(site, groundAt),
            light: lightSpot(site, groundAt),
            near,
            far,
            nearShown: true,
            triangles: { near: nearBuilder.triangles(), far: farBuilder.triangles() },
          });
          for (const [x0, y0, z0, x1, y1, z1] of siteSolids(site, groundAt)) {
            const desc = rapier.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2)
              .setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
            colliders.push(world.createCollider(desc));
          }
        }
        removeColliders = (): void => {
          for (const collider of colliders) world.removeCollider(collider, false);
        };
        if (sites.some((site) => site.id === 'cowork')) {
          tech = await createCoworkTech({
            baseUrl: ctx.assetBaseUrl,
            quality,
            anisotropy: ctx.settings.anisotropy,
            groundAt,
            physics: ctx.physics,
          });
          if (tech) root.add(tech.root);
          root.userData.coworkTech = tech?.root.userData.coworkTech ?? null;
        }
        light = new PointLight(0xffc98a, 0, SITE_LIGHT_RANGE_M, 2);
        light.name = 'landmarks-light';
        light.castShadow = false;
        light.position.copy(states[0].light);
        root.add(light);
        root.userData.sites = states.map((s) => ({ id: s.site.id, triangles: s.triangles }));
      }
      ctx.scene.add(root);
    },
    update(dt: number, ctx: WorldContext): void {
      if (!materials || states.length === 0) return;
      const night = nightShare(ctx.env.daylight);
      materials.lit.emissiveIntensity = 1.6 * night;
      materials.glow.emissiveIntensity = 0.12 + 3.2 * night;
      materials.sign.emissiveIntensity = 0.06 + 1.3 * night;
      const lod = ctx.settings.lod;
      const camera = ctx.camera.position;
      tech?.update(camera, night);
      let nearest: SiteState | null = null;
      let nearestDistance = Infinity;
      for (const state of states) {
        const distance = camera.distanceTo(state.centre);
        if (distance < nearestDistance) {
          nearest = state;
          nearestDistance = distance;
        }
        const limit = lod.nearM * (state.nearShown ? NEAR_LEAVE : NEAR_ENTER);
        state.nearShown = distance < limit;
        state.near.visible = state.nearShown;
        state.far.visible = !state.nearShown && distance < lod.farM * 2.5;
      }
      if (light && nearest) {
        light.position.copy(nearest.light);
        light.intensity = nearest.nearShown ? SITE_LIGHT_CD * night : 0;
      }
      sinceRefresh += dt;
      if (sinceRefresh >= TEXTURE_REFRESH_S) {
        sinceRefresh = 0;
        refreshTextures();
      }
    },
    dispose(): void {
      removeColliders?.();
      removeColliders = null;
      tech?.dispose();
      tech = null;
      if (root) {
        root.traverse((object) => {
          if (object instanceof Mesh) object.geometry.dispose();
        });
        root.removeFromParent();
      }
      if (materials) for (const material of Object.values(materials)) material.dispose();
      signs?.dispose();
      materials = null;
      signs = null;
      light = null;
      root = null;
      states = [];
    },
  };
}
