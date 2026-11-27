// Light builds of a cast figure that keep its face (round 20 fix).
//
//   node tools/blender/char_face_lod.mjs <full.glb> <out.glb> --body 0.12 [--head-error 0.0015]
//     [--hat] [--skin-error e] [--face-error e] [--hand-error e] [--body-error e] [--prune]
//
// The plain simplify of the first round (gltf-transform simplify 0.22 / 0.11 of the whole mesh)
// melted the faces, tore the hair cards and let skin poke through the clothes. Here:
//   1. skin a garment hides is cut away (its normal ray meets a garment within 4 % of the
//      figure height), and so are under-layers of clothes (normal and three of four tilted rays
//      within 1.7 %); `--hat` also cuts the hair above the brim of a hat;
//   2. the scalp under the hair sinks a little, so a seated, bent head does not show bald
//      patches through the hair cards;
//   3. skin, clothes and the pieces of the head are simplified each on their own (garments touch
//      the skin at shared positions; together they were taken for UV seams): the visible skin
//      by `--skin-error`, the hands by `--hand-error` (else whole), the clothes to `--body` of
//      their triangles within `--body-error`, hair and hats by `--head-error`, the face skin by
//      `--face-error` (else whole). Errors are shares of the figure height. Eyes, brows and
//      glasses stay whole.
// Last, the atlas texels no triangle covers take the colour of the nearest covered ones (push-
// pull fill), so a simplified triangle that spans a concave UV island samples cloth, not the
// atlas background.
// --prune: pieces of the head smaller than `--head-error` (lashes, thin hair cards) may go.
// Input: a packed figure (char_pack.py), meshopt and quantisation are decoded. Output: plain
// floats and the same textures; finish with
//   gltf-transform optimize <out.glb> <final.glb> --compress meshopt --texture-compress false
//     --simplify false
// Needs @gltf-transform 4.5 and meshoptimizer 1.x; set GLTF_TRANSFORM_MODULES to the
// node_modules folder that holds them (default: the workspace's).
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MODULES = resolve(process.env.GLTF_TRANSFORM_MODULES ?? 'node_modules');
const req = createRequire(join(MODULES, 'noop.js'));
const load = async (name) => import(pathToFileURL(req.resolve(name)).href);
const { NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS } = await load('@gltf-transform/extensions');
const { dequantize, compactPrimitive, prune } = await load('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptSimplifier } = await load('meshoptimizer');
const sharp = (await load('sharp')).default;

const HEAD = new Set(['neck', 'Head', 'head_end', 'headfront']);
const HANDS = new Set(['LeftHand', 'RightHand']);
/** Reach of the hidden-surface rays, as a share of the figure height (3 cm on 1.75 m). */
const HIDE_REACH = 0.017;

function args() {
  const [src, dst, ...rest] = process.argv.slice(2);
  if (!src || !dst) throw new Error('usage: char_face_lod.mjs <full.glb> <out.glb> --body 0.2');
  const at = rest.indexOf('--body');
  const he = rest.indexOf('--head-error');
  return {
    src,
    dst,
    body: at >= 0 ? Number(rest[at + 1]) : 0.2,
    headErr: he >= 0 ? Number(rest[he + 1]) : 0.0012,
    hat: rest.includes('--hat'),
    pruneHead: rest.includes('--prune'),
    handErr: rest.includes('--hand-error') ? Number(rest[rest.indexOf('--hand-error') + 1]) : 0,
    faceErr: rest.includes('--face-error') ? Number(rest[rest.indexOf('--face-error') + 1]) : 0,
    skinErr: rest.includes('--skin-error') ? Number(rest[rest.indexOf('--skin-error') + 1]) : 0,
    bodyErr: rest.includes('--body-error') ? Number(rest[rest.indexOf('--body-error') + 1]) : 0.006,
  };
}

/** Uniform grid of triangles for short rays. */
function grid(pos, tri, cell) {
  const cells = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;
  for (let t = 0; t < tri.length / 3; t += 1) {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k += 1) {
      const v = tri[t * 3 + k];
      for (let a = 0; a < 3; a += 1) {
        lo[a] = Math.min(lo[a], pos[v * 3 + a]);
        hi[a] = Math.max(hi[a], pos[v * 3 + a]);
      }
    }
    for (let x = Math.floor(lo[0] / cell); x <= Math.floor(hi[0] / cell); x += 1) {
      for (let y = Math.floor(lo[1] / cell); y <= Math.floor(hi[1] / cell); y += 1) {
        for (let z = Math.floor(lo[2] / cell); z <= Math.floor(hi[2] / cell); z += 1) {
          const k = key(x, y, z);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(t);
        }
      }
    }
  }
  return (p, q) => {
    const out = new Set();
    for (let x = Math.floor(Math.min(p[0], q[0]) / cell); x <= Math.floor(Math.max(p[0], q[0]) / cell); x += 1) {
      for (let y = Math.floor(Math.min(p[1], q[1]) / cell); y <= Math.floor(Math.max(p[1], q[1]) / cell); y += 1) {
        for (let z = Math.floor(Math.min(p[2], q[2]) / cell); z <= Math.floor(Math.max(p[2], q[2]) / cell); z += 1) {
          for (const t of cells.get(key(x, y, z)) ?? []) out.add(t);
        }
      }
    }
    return out;
  };
}

/** Möller-Trumbore: distance along d to triangle t, or Infinity. */
function hit(pos, tri, t, o, d) {
  const i0 = tri[t * 3] * 3;
  const i1 = tri[t * 3 + 1] * 3;
  const i2 = tri[t * 3 + 2] * 3;
  const e1 = [pos[i1] - pos[i0], pos[i1 + 1] - pos[i0 + 1], pos[i1 + 2] - pos[i0 + 2]];
  const e2 = [pos[i2] - pos[i0], pos[i2 + 1] - pos[i0 + 1], pos[i2 + 2] - pos[i0 + 2]];
  const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(det) < 1e-12) return Infinity;
  const s = [o[0] - pos[i0], o[1] - pos[i0 + 1], o[2] - pos[i0 + 2]];
  const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
  if (u < 0 || u > 1) return Infinity;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
  if (v < 0 || u + v > 1) return Infinity;
  const dist = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
  return dist > 0 ? dist : Infinity;
}

function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/**
 * Triangles hidden under another surface (under-layers of clothes): the normal ray and three of
 * four tilted rays meet one within `reach`. Skin (`onSkin`) counts as hidden under a garment
 * by the normal ray alone within 2.5 x `reach` (loose knits, necklines); skin meeting skin (an armpit, the
 * inside of a thigh) never counts.
 */
function hidden(pos, tri, keep, reach, onSkin) {
  const near = grid(pos, tri, reach * 2.5);
  const out = new Uint8Array(tri.length / 3);
  for (let t = 0; t < tri.length / 3; t += 1) {
    if (keep[t]) continue;
    const [a, b, c] = [tri[t * 3] * 3, tri[t * 3 + 1] * 3, tri[t * 3 + 2] * 3];
    const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
    const e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const n = normalize([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0]]);
    const u = normalize(e1);
    const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const o = [0, 1, 2].map((k) => (pos[a + k] + pos[b + k] + pos[c + k]) / 3 + n[k] * reach * 0.02);
    const tilt = 0.6;
    const dirs = [n, ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) =>
      normalize([0, 1, 2].map((k) => n[k] + tilt * (u[k] * x + w[k] * y))))];
    const skin = onSkin[t] === 1;
    const range = skin ? reach * 2.5 : reach;
    const allowed = skin ? 4 : 1;
    let misses = 0;
    for (const [r, d] of dirs.entries()) {
      const end = [0, 1, 2].map((k) => o[k] + d[k] * range);
      let best = Infinity;
      for (const s of near(o, end)) {
        if (s === t || (skin && onSkin[s])) continue;
        best = Math.min(best, hit(pos, tri, s, o, d));
        if (best <= range) break;
      }
      if (best > range) misses += r === 0 ? allowed + 1 : 1;
      if (misses > allowed) break;
    }
    const covered = misses <= allowed;
    out[t] = covered ? 1 : 0;
  }
  return out;
}

/**
 * The atlas tile of the body: the aligned half-atlas square (the body tile is 512 px of 1024 and
 * never halved, char_workers_locals.py TILE) that holds the UV island of `grip` (a hand).
 */
function bodyTile(uv, tri, grip) {
  const n = uv.length / 2;
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  for (let t = 0; t < tri.length; t += 3) {
    for (const k of [1, 2]) parent[find(tri[t + k])] = find(tri[t]);
  }
  const root = find(grip);
  const lo = [Infinity, Infinity];
  const hi = [-Infinity, -Infinity];
  for (let i = 0; i < n; i += 1) {
    if (find(i) !== root) continue;
    for (const a of [0, 1]) {
      lo[a] = Math.min(lo[a], uv[i * 2 + a]);
      hi[a] = Math.max(hi[a], uv[i * 2 + a]);
    }
  }
  for (const size of [0.5, 1]) {
    const u = Math.floor((lo[0] + 1e-4) / size) * size;
    const v = Math.floor((lo[1] + 1e-4) / size) * size;
    if (hi[0] <= u + size + 1e-4 && hi[1] <= v + size + 1e-4) return { u, v, size };
  }
  return { u: 0, v: 0, size: 1 };
}

/**
 * Sink the scalp under the hair (and a hat): skin of the head above the brows, or on the back of
 * the head, whose normal meets another piece within `reach` moves `depth` inwards. Seated and
 * bent forwards, the hair's own weights let the scalp poke through it as bald patches.
 */
function sinkScalp(position, tri, skin, head, reach, depth) {
  const n = position.length / 3;
  const key = (i) => `${position[i * 3].toFixed(5)},${position[i * 3 + 1].toFixed(5)},` +
    `${position[i * 3 + 2].toFixed(5)}`;
  const slot = new Map();
  const of = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    const k = key(i);
    if (!slot.has(k)) slot.set(k, slot.size);
    of[i] = slot.get(k);
  }
  const normal = new Float32Array(slot.size * 3);
  for (let t = 0; t < tri.length; t += 3) {
    if (!(skin[tri[t]] && skin[tri[t + 1]] && skin[tri[t + 2]])) continue;
    const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3];
    const e1 = [0, 1, 2].map((k) => position[b + k] - position[a + k]);
    const e2 = [0, 1, 2].map((k) => position[c + k] - position[a + k]);
    const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const v of [tri[t], tri[t + 1], tri[t + 2]]) {
      for (let k = 0; k < 3; k += 1) normal[of[v] * 3 + k] += f[k];
    }
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i += 1) {
    if (!skin[i] || head[i] < 0.5) continue;
    lo = Math.min(lo, position[i * 3 + 1]);
    hi = Math.max(hi, position[i * 3 + 1]);
  }
  const others = [];
  for (let t = 0; t < tri.length; t += 3) {
    if (!(skin[tri[t]] && skin[tri[t + 1]] && skin[tri[t + 2]])) others.push(tri[t], tri[t + 1], tri[t + 2]);
  }
  const near = grid(position, others, reach * 1.5);
  const moved = new Map();
  let count = 0;
  for (let i = 0; i < n; i += 1) {
    if (!skin[i] || head[i] < 0.5) continue;
    const d = normalize(Array.from(normal.subarray(of[i] * 3, of[i] * 3 + 3)));
    const y = (position[i * 3 + 1] - lo) / Math.max(hi - lo, 1e-6);
    // Above the brows, or the back of the head above the ears (figures look to +z).
    if (!(y > 0.72 || (y > 0.45 && d[2] < -0.35))) continue;
    let shift = moved.get(of[i]);
    if (shift === undefined) {
      const o = [0, 1, 2].map((k) => position[i * 3 + k]);
      const end = [0, 1, 2].map((k) => o[k] + d[k] * reach);
      let best = Infinity;
      for (const s of near(o, end)) best = Math.min(best, hit(position, others, s, o, d));
      shift = best <= reach ? d.map((v) => -v * depth) : null;
      moved.set(of[i], shift);
    }
    if (!shift) continue;
    for (let k = 0; k < 3; k += 1) position[i * 3 + k] += shift[k];
    count += 1;
  }
  return count;
}

/** Piece (connected through shared positions) of every vertex. */
function pieces(pos, tri) {
  const n = pos.length / 3;
  const slot = new Map();
  const of = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    const k = `${pos[i * 3].toFixed(5)},${pos[i * 3 + 1].toFixed(5)},${pos[i * 3 + 2].toFixed(5)}`;
    if (!slot.has(k)) slot.set(k, slot.size);
    of[i] = slot.get(k);
  }
  const parent = Int32Array.from({ length: slot.size }, (_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  for (let t = 0; t < tri.length; t += 3) {
    const a = find(of[tri[t]]);
    for (const k of [1, 2]) parent[find(of[tri[t + k]])] = a;
  }
  return Int32Array.from(of, (s) => find(s));
}

/** Triangles of the piece that holds the topmost vertex. */
function topPiece(pos, tri) {
  const piece = pieces(pos, tri);
  let top = 0;
  for (let i = 1; i < piece.length; i += 1) if (pos[i * 3 + 1] > pos[top * 3 + 1]) top = i;
  const out = new Uint8Array(tri.length / 3);
  for (let t = 0; t < out.length; t += 1) out[t] = piece[tri[t * 3]] === piece[top] ? 1 : 0;
  return out;
}

/** Cut what lies above the brim of the hat and inside its outline (hair poking through). */
function underHat(pos, tri) {
  const piece = topPiece(pos, tri);
  let brim = Infinity;
  const lo = [Infinity, Infinity];
  const hi = [-Infinity, -Infinity];
  for (let t = 0; t < piece.length; t += 1) {
    if (!piece[t]) continue;
    for (let k = 0; k < 3; k += 1) {
      const v = tri[t * 3 + k] * 3;
      brim = Math.min(brim, pos[v + 1]);
      lo[0] = Math.min(lo[0], pos[v]);
      hi[0] = Math.max(hi[0], pos[v]);
      lo[1] = Math.min(lo[1], pos[v + 2]);
      hi[1] = Math.max(hi[1], pos[v + 2]);
    }
  }
  const out = new Uint8Array(piece.length);
  for (let t = 0; t < piece.length; t += 1) {
    if (piece[t]) continue;
    let inside = true;
    for (let k = 0; k < 3 && inside; k += 1) {
      const v = tri[t * 3 + k] * 3;
      inside = pos[v + 1] > brim && pos[v] > lo[0] && pos[v] < hi[0] &&
        pos[v + 2] > lo[1] && pos[v + 2] < hi[1];
    }
    out[t] = inside ? 1 : 0;
  }
  return out;
}

/** Fill the texels of `image` (RGBA, w x h) outside `mask` from the covered ones (push-pull). */
function pushPull(image, mask, w, h) {
  const levels = [{ c: Float32Array.from(image), m: Float32Array.from(mask), w, h }];
  for (let i = 0; i < 4 * w * h; i += 1) levels[0].c[i] *= mask[i >> 2];
  while (levels.at(-1).w > 1 && levels.at(-1).h > 1) {
    const a = levels.at(-1);
    const b = { w: a.w >> 1, h: a.h >> 1 };
    b.c = new Float32Array(b.w * b.h * 4);
    b.m = new Float32Array(b.w * b.h);
    for (let y = 0; y < b.h; y += 1) {
      for (let x = 0; x < b.w; x += 1) {
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const s = (y * 2 + dy) * a.w + x * 2 + dx;
          b.m[y * b.w + x] += a.m[s];
          for (let k = 0; k < 4; k += 1) b.c[(y * b.w + x) * 4 + k] += a.c[s * 4 + k];
        }
      }
    }
    levels.push(b);
  }
  // Pull: every level fills its empty texels from the next coarser one.
  for (let l = levels.length - 2; l >= 0; l -= 1) {
    const a = levels[l];
    const b = levels[l + 1];
    for (let y = 0; y < a.h; y += 1) {
      for (let x = 0; x < a.w; x += 1) {
        const i = y * a.w + x;
        if (a.m[i] > 0) continue;
        const j = Math.min(y >> 1, b.h - 1) * b.w + Math.min(x >> 1, b.w - 1);
        a.m[i] = b.m[j] > 0 ? 1 : 0;
        for (let k = 0; k < 4; k += 1) a.c[i * 4 + k] = b.m[j] > 0 ? b.c[j * 4 + k] / b.m[j] : 0;
      }
    }
  }
  const out = Uint8Array.from(image);
  const top = levels[0];
  for (let i = 0; i < w * h; i += 1) {
    if (mask[i]) continue;
    for (let k = 0; k < 4; k += 1) out[i * 4 + k] = Math.round(top.c[i * 4 + k]);
  }
  return out;
}

/** Texels the triangles cover (uv in 0..1, image rows from the top), grown by one texel. */
function coverage(uv, tri, w, h) {
  const mask = new Uint8Array(w * h);
  for (let t = 0; t < tri.length; t += 3) {
    const p = [0, 1, 2].map((k) => [uv[tri[t + k] * 2] * w, uv[tri[t + k] * 2 + 1] * h]);
    const x0 = Math.max(Math.floor(Math.min(p[0][0], p[1][0], p[2][0])) - 1, 0);
    const x1 = Math.min(Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])) + 1, w - 1);
    const y0 = Math.max(Math.floor(Math.min(p[0][1], p[1][1], p[2][1])) - 1, 0);
    const y1 = Math.min(Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])) + 1, h - 1);
    const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const q = [x + 0.5, y + 0.5];
        const e = (a, b) => ((b[0] - a[0]) * (q[1] - a[1]) - (q[0] - a[0]) * (b[1] - a[1])) / area;
        const pad = 1.5 / Math.sqrt(Math.abs(area));
        if (e(p[1], p[2]) >= -pad && e(p[2], p[0]) >= -pad && e(p[0], p[1]) >= -pad) {
          mask[y * w + x] = 1;
        }
      }
    }
  }
  return mask;
}

const { src, dst, body, headErr, hat, bodyErr, skinErr, faceErr, pruneHead, handErr } = args();
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
});
const doc = await io.read(src);
await doc.transform(dequantize());
for (const name of ['EXT_meshopt_compression', 'KHR_mesh_quantization']) {
  doc.getRoot().listExtensionsUsed().find((e) => e.extensionName === name)?.dispose();
}
const stats = [];
/** Base colour texture -> [uv, full triangles] of the primitives that use it. */
const covered = new Map();
for (const skin of doc.getRoot().listSkins()) {
  const names = skin.listJoints().map((j) => j.getName());
  const users = doc.getRoot().listNodes().filter((n) => n.getSkin() === skin && n.getMesh());
  for (const node of users) {
    for (const prim of node.getMesh().listPrimitives()) {
      const pos = prim.getAttribute('POSITION').getArray();
      const n = pos.length / 3;
      const joints = prim.getAttribute('JOINTS_0');
      const weights = prim.getAttribute('WEIGHTS_0');
      const uvAttr = prim.getAttribute('TEXCOORD_0');
      const share = (set) => {
        const out = new Float32Array(n);
        const j = [0, 0, 0, 0];
        const w = [0, 0, 0, 0];
        for (let i = 0; i < n; i += 1) {
          joints.getElement(i, j);
          weights.getElement(i, w);
          for (let k = 0; k < 4; k += 1) if (set.has(names[j[k]])) out[i] += w[k];
        }
        return out;
      };
      const head = share(HEAD);
      const hands = share(HANDS);
      const tri = Uint32Array.from(prim.getIndices().getArray());
      const texture = prim.getMaterial()?.getBaseColorTexture();
      if (texture && uvAttr) {
        if (!covered.has(texture)) covered.set(texture, []);
        covered.get(texture).push([Float32Array.from(uvAttr.getArray()), tri]);
      }
      // The body (skin) has its own square tile in the atlas (char_dress.py packs one tile per
      // part): the tile that holds the hands. Garments, hair, brows, lashes, eyes, glasses and
      // hats sit in tiles of their own.
      const uv = uvAttr ? Float32Array.from(uvAttr.getArray()) : new Float32Array(n * 2);
      let grip = 0;
      for (let i = 1; i < n; i += 1) if (hands[i] > hands[grip]) grip = i;
      const tile = bodyTile(uv, tri, grip);
      const skin = new Uint8Array(n);
      for (let i = 0; i < n; i += 1) {
        const [u, v] = [uv[i * 2], uv[i * 2 + 1]];
        skin[i] = u >= tile.u && u <= tile.u + tile.size && v >= tile.v && v <= tile.v + tile.size ? 1 : 0;
      }
      const lock = new Uint8Array(n);
      for (let i = 0; i < n; i += 1) {
        lock[i] = skin[i] || head[i] >= 0.5 || hands[i] >= 0.5 ? 1 : 0;
      }
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < n; i += 1) {
        lo = Math.min(lo, pos[i * 3 + 1]);
        hi = Math.max(hi, pos[i * 3 + 1]);
      }
      const height = hi - lo;
      const onSkin = new Uint8Array(tri.length / 3);
      for (let t = 0; t < onSkin.length; t += 1) {
        onSkin[t] = skin[tri[t * 3]] && skin[tri[t * 3 + 1]] && skin[tri[t * 3 + 2]] ? 1 : 0;
      }
      // A triangle of the head or the hands is never cut. The neck joint reaches down into the
      // upper chest, so skin counts as head only from 60 % head weight: below that a neckline
      // covers it, and kept, it poked through the simplified sweaters.
      const keep = new Uint8Array(tri.length / 3);
      for (let t = 0; t < keep.length; t += 1) {
        const [a, b, c] = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]];
        const bar = onSkin[t] ? 0.6 : 0.2;
        keep[t] = head[a] > bar || head[b] > bar || head[c] > bar ||
          (hands[a] >= 0.5 && hands[b] >= 0.5 && hands[c] >= 0.5) ? 1 : 0;
      }
      const cut = hidden(pos, tri, keep, HIDE_REACH * height, onSkin);
      if (hat) {
        const capped = underHat(pos, tri);
        for (let t = 0; t < cut.length; t += 1) cut[t] |= capped[t];
      }
      const visible = [];
      for (let t = 0; t < cut.length; t += 1) {
        if (!cut[t]) visible.push(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]);
      }
      const vis = Uint32Array.from(visible);
      const position = Float32Array.from(pos);
      const sunk = sinkScalp(position, vis, skin, head, 0.012 * height, 0.004 * height);
      // Each pass sees only its own triangles and vertices: garments touch the skin at shared
      // positions, and a simplifier that saw both took those for UV seams and stitched garment
      // triangles to skin texels (skin patches on the sweaters).
      const pass = (indices, member, locked, ratio, error, flags, weight = 0.5) => {
        const own = [];
        const rest = [];
        for (let t = 0; t < indices.length; t += 3) {
          const tri3 = [indices[t], indices[t + 1], indices[t + 2]];
          (tri3.every((i) => member[i]) ? own : rest).push(...tri3);
        }
        const local = new Map();
        const back = [];
        const sub = Uint32Array.from(own, (i) => {
          if (!local.has(i)) {
            local.set(i, back.length);
            back.push(i);
          }
          return local.get(i);
        });
        const p = new Float32Array(back.length * 3);
        const q = new Float32Array(back.length * 2);
        const l = new Uint8Array(back.length);
        back.forEach((i, k) => {
          p.set(position.subarray(i * 3, i * 3 + 3), k * 3);
          q.set(uv.subarray(i * 2, i * 2 + 2), k * 2);
          l[k] = locked[i];
        });
        let fixed = 0;
        for (let t = 0; t < sub.length; t += 3) if (l[sub[t]] && l[sub[t + 1]] && l[sub[t + 2]]) fixed += 1;
        const target = (fixed + Math.round((sub.length / 3 - fixed) * ratio)) * 3;
        const [out, err] = sub.length === 0 ? [sub, 0]
          : MeshoptSimplifier.simplifyWithAttributes(sub, p, 3, q, 2, [weight, weight], l, target,
            error, flags);
        return [Uint32Array.from([...rest, ...Array.from(out, (k) => back[k])]), err];
      };
      const notSkin = Uint8Array.from(skin, (k) => 1 - k);
      // 1. The visible skin, only where it hardly moves (`--skin-error`): below the head and the
      // hands. Skin is never collapsed far, so no chord of it can cut through a garment.
      let step = vis;
      if (skinErr > 0) {
        const skinLock = Uint8Array.from(skin, (_, i) => (head[i] >= 0.2 || hands[i] >= 0.5 ? 1 : 0));
        [step] = pass(step, skin, skinLock, 0, skinErr * height, ['ErrorAbsolute', 'LockBorder']);
      }
      // 1b. The hands, for builds seen from a metre or more (`--hand-error`): fingers keep
      // their shape within that share of the height.
      if (handErr > 0) {
        const handLock = Uint8Array.from(hands, (h) => (h >= 0.5 ? 0 : 1));
        [step] = pass(step, skin, handLock, 0, handErr * height, ['ErrorAbsolute'], 1);
      }
      // 2. Garments down to `--body` of their triangles, head and hands locked.
      const [garments, error] = pass(step, notSkin, lock, body, bodyErr, ['LockBorder']);
      // 3. Hair, brows, lashes, eyes, glasses and hats alone: only what moves the surface by less
      // than `--head-error` of the figure height (2 mm on 1.75 m) goes, so hair cards stay whole.
      // Eyes stay whole (small round pieces: collapsed, they showed as white slits), and so do
      // glasses, brows and lashes.
      const headLock = Uint8Array.from(head, (h) => (h >= 0.5 ? 0 : 1));
      const piece = pieces(position, vis);
      const box = new Map();
      for (let i = 0; i < n; i += 1) {
        if (skin[i] || head[i] < 0.5) continue;
        const b = box.get(piece[i]) ?? [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        for (let k = 0; k < 3; k += 1) {
          b[k] = Math.min(b[k], position[i * 3 + k]);
          b[k + 3] = Math.max(b[k + 3], position[i * 3 + k]);
        }
        box.set(piece[i], b);
      }
      let front = -Infinity;
      for (let i = 0; i < n; i += 1) if (head[i] >= 0.5) front = Math.max(front, position[i * 3 + 2]);
      for (let i = 0; i < n; i += 1) {
        const b = box.get(piece[i]);
        if (skin[i] || !b) continue;
        const size = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
        // Round (an eyeball), not flat like a hair card.
        const eye = Math.max(...size) < 0.02 * height && Math.min(...size) > 0.6 * Math.max(...size);
        // Wide, low and at the front of the face: glasses, brows, lashes (frames collapsed into
        // dark triangles over the lenses).
        const rim = size[0] > 0.02 * height && size[1] < 0.03 * height && b[5] > front - 0.01 * height;
        if (eye || rim) headLock[i] = 1;
      }
      let [simple, headError] = pass(garments, notSkin, headLock, 0, headErr * height,
        pruneHead ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute'], 1);
      // 4. For the lightest builds (`--face-error`), the skin of the head too, by less than that
      // share of the height: lids, nose and lips stay where they are, flat cheeks merge.
      if (faceErr > 0) {
        [simple] = pass(simple, skin, headLock, 0, faceErr * height, ['ErrorAbsolute', 'LockBorder'], 1);
      }
      prim.getAttribute('POSITION').setArray(position);
      prim.getIndices().setArray(simple);
      compactPrimitive(prim);
      stats.push({
        mesh: node.getMesh().getName(),
        before: tri.length / 3,
        hiddenCut: tri.length / 3 - vis.length / 3,
        sunk,
        tile,
        after: simple.length / 3,
        error: Number(error.toFixed(4)),
        headError: Number(headError.toFixed(5)),
      });
    }
  }
}
// The full figure's triangles mark what the atlas paints; everything else takes its neighbours.
for (const [texture, tris] of covered) {
  const { data, info } = await sharp(Buffer.from(texture.getImage())).ensureAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  const mask = new Uint8Array(info.width * info.height);
  for (const [uv, tri] of tris) {
    const m = coverage(uv, tri, info.width, info.height);
    for (let i = 0; i < m.length; i += 1) mask[i] |= m[i];
  }
  const filled = pushPull(data, mask, info.width, info.height);
  const webp = await sharp(Buffer.from(filled), {
    raw: { width: info.width, height: info.height, channels: 4 },
  }).webp({ quality: 82, alphaQuality: 100 }).toBuffer();
  texture.setImage(new Uint8Array(webp)).setMimeType('image/webp');
}
await doc.transform(prune());
await io.write(dst, doc);
console.log(JSON.stringify({ src, dst, body, stats }));
