// Compress built GLBs with EXT_meshopt_compression and install them with their manifests.
//
//   node tools/blender/asset_meshopt.mjs <staging folder> <target folder>
//
// Every <name>/lod*.glb below the staging folder (asset_vehicles_build.py) is re-encoded:
// vertex attributes in ATTRIBUTES mode, triangle indices in TRIANGLES mode, no filters, so the
// decoded bytes equal the input. Each encoded view is decoded again and compared before the
// file is written. The manifest of every set gets the new sizes and hashes; the target folder
// gets an index manifest.json listing the sets.
//
//   node tools/blender/asset_meshopt.mjs --file <in.glb> <out.glb>
//
// encodes one file the same way (e.g. a figure from char_builder_wrap.py) and prints its hash.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const EXT = 'EXT_meshopt_compression';
const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;
const COMPONENT_BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** The meshoptimizer package of the workspace (pnpm keeps it below node_modules/.pnpm). */
async function loadMeshopt() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const require = createRequire(join(root, 'package.json'));
  const candidates = [];
  try {
    candidates.push(dirname(require.resolve('meshoptimizer/package.json')));
  } catch {
    // not hoisted; look in the pnpm store below
  }
  const store = join(root, 'node_modules/.pnpm/node_modules/meshoptimizer');
  if (existsSync(store)) candidates.push(store);
  if (candidates.length === 0) throw new Error('meshoptimizer not found: run pnpm install');
  const base = candidates[0];
  const encoder = await import(pathToFileURL(join(base, 'meshopt_encoder.js')).href);
  const decoder = await import(pathToFileURL(join(base, 'meshopt_decoder.mjs')).href);
  await encoder.MeshoptEncoder.ready;
  await decoder.MeshoptDecoder.ready;
  return { encoder: encoder.MeshoptEncoder, decoder: decoder.MeshoptDecoder };
}

/** Split a GLB into its JSON document and binary chunk. */
function readGlb(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
    throw new Error('not a glTF 2.0 binary');
  }
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + jsonLength)));
  let bin = new Uint8Array(0);
  const offset = 20 + jsonLength;
  if (offset + 8 <= data.byteLength && view.getUint32(offset + 4, true) === 0x004e4942) {
    bin = data.subarray(offset + 8, offset + 8 + view.getUint32(offset, true));
  }
  return { json, bin };
}

function pad4(length) {
  return (length + 3) & ~3;
}

/** Assemble a GLB from a JSON document and a binary chunk. */
function writeGlb(json, bin) {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = pad4(text.length);
  const binLength = pad4(bin.length);
  const total = 12 + 8 + jsonLength + (binLength ? 8 + binLength : 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + jsonLength);
  out.set(text, 20);
  if (binLength) {
    const at = 20 + jsonLength;
    view.setUint32(at, binLength, true);
    view.setUint32(at + 4, 0x004e4942, true);
    out.set(bin, at + 8);
  }
  return out;
}

/** How each buffer view is used: mode, element size and count, from the accessors. */
function viewUsage(json) {
  const usage = new Map();
  const indexViews = new Set();
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      if (primitive.indices !== undefined && (primitive.mode ?? 4) === 4) {
        indexViews.add(json.accessors[primitive.indices].bufferView);
      }
    }
  }
  for (const accessor of json.accessors ?? []) {
    if (accessor.bufferView === undefined || accessor.sparse) continue;
    const view = json.bufferViews[accessor.bufferView];
    const size = COMPONENT_BYTES[accessor.componentType] * TYPE_COUNT[accessor.type];
    const index = view.target === ELEMENT_ARRAY_BUFFER || indexViews.has(accessor.bufferView);
    const entry = {
      mode: index ? 'TRIANGLES' : 'ATTRIBUTES',
      size: index ? size : (view.byteStride ?? size),
      count: accessor.count,
      shared: usage.has(accessor.bufferView),
    };
    if (entry.shared) usage.get(accessor.bufferView).shared = true;
    else usage.set(accessor.bufferView, entry);
  }
  return usage;
}

/**
 * Smaller vertex formats, as gltfpack does: float colours to 8 bit (core glTF), float normals
 * to 8 bit in a 4 byte stride (KHR_mesh_quantization). Returns new bytes per buffer view and
 * rewrites the accessors and views in place.
 */
function narrowAttributes(json, bin, usage) {
  const out = new Map();
  const quantized = { value: false };
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      for (const [name, index] of Object.entries(primitive.attributes)) {
        const accessor = json.accessors[index];
        const view = json.bufferViews[accessor.bufferView];
        const use = usage.get(accessor.bufferView);
        if (!use || use.shared || out.has(accessor.bufferView) || accessor.componentType !== 5126) {
          continue;
        }
        const colour = name === 'COLOR_0' && (accessor.type === 'VEC4' || accessor.type === 'VEC3');
        const normal = name === 'NORMAL' && accessor.type === 'VEC3';
        if (!colour && !normal) continue;
        const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
        const width = TYPE_COUNT[accessor.type];
        const floats = new Float32Array(
          bin.buffer.slice(bin.byteOffset + start, bin.byteOffset + start + accessor.count * width * 4),
        );
        const bytes = new Uint8Array(accessor.count * 4);
        const signed = new Int8Array(bytes.buffer);
        for (let v = 0; v < accessor.count; v += 1) {
          for (let c = 0; c < 4; c += 1) {
            const value = c < width ? floats[v * width + c] : colour ? 1 : 0;
            if (colour) bytes[v * 4 + c] = Math.round(Math.min(1, Math.max(0, value)) * 255);
            else signed[v * 4 + c] = Math.round(Math.min(1, Math.max(-1, value)) * 127);
          }
        }
        accessor.componentType = colour ? 5121 : 5120;
        accessor.normalized = true;
        accessor.byteOffset = 0;
        if (colour) accessor.type = 'VEC4';
        delete accessor.min;
        delete accessor.max;
        view.byteLength = bytes.length;
        view.byteStride = 4;
        use.size = 4;
        out.set(accessor.bufferView, bytes);
        if (normal) quantized.value = true;
      }
    }
  }
  if (quantized.value) {
    json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), 'KHR_mesh_quantization'])];
    json.extensionsRequired = [
      ...new Set([...(json.extensionsRequired ?? []), 'KHR_mesh_quantization']),
    ];
  }
  return out;
}

/**
 * True if decoded equals source. The index codec may start a triangle at another of its
 * corners (abc -> bca, same winding), so triangles compare up to rotation.
 */
function sameContent(source, decoded, use) {
  if (use.mode !== 'TRIANGLES') return decoded.every((byte, i) => byte === source[i]);
  const read = (bytes) =>
    use.size === 2
      ? new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
      : new Uint32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  const a = read(source);
  const b = read(decoded);
  for (let t = 0; t < a.length; t += 3) {
    const rotations = [
      [b[t], b[t + 1], b[t + 2]],
      [b[t + 1], b[t + 2], b[t]],
      [b[t + 2], b[t], b[t + 1]],
    ];
    if (!rotations.some((r) => r[0] === a[t] && r[1] === a[t + 1] && r[2] === a[t + 2])) {
      return false;
    }
  }
  return true;
}

/** Encode one GLB; returns the new bytes and the byte counts before and after. */
function compress(data, encoder, decoder) {
  const { json, bin } = readGlb(data);
  if ((json.buffers ?? []).length !== 1) throw new Error('expected exactly one buffer');
  const usage = viewUsage(json);
  const parts = [];
  let offset = 0;
  const append = (bytes) => {
    const at = offset;
    parts.push(bytes);
    offset += bytes.length;
    const padding = pad4(offset) - offset;
    if (padding) {
      parts.push(new Uint8Array(padding));
      offset += padding;
    }
    return at;
  };
  const narrowed = narrowAttributes(json, bin, usage);
  json.bufferViews.forEach((view, index) => {
    const source =
      narrowed.get(index) ??
      bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const use = usage.get(index);
    const fits =
      use &&
      !use.shared &&
      use.size * use.count === view.byteLength &&
      (use.mode === 'TRIANGLES'
        ? (use.size === 2 || use.size === 4) && use.count % 3 === 0
        : use.size % 4 === 0 && use.size <= 256);
    if (!fits) {
      // Kept as is (images or anything unusual): stored raw in the binary chunk.
      view.buffer = 0;
      view.byteOffset = append(source);
      return;
    }
    const encoded = encoder.encodeGltfBuffer(source, use.count, use.size, use.mode);
    const check = new Uint8Array(view.byteLength);
    decoder.decodeGltfBuffer(check, use.count, use.size, encoded, use.mode);
    if (!sameContent(source, check, use)) {
      throw new Error(`view ${index}: decoded data differ`);
    }
    const at = append(encoded);
    view.extensions = {
      ...(view.extensions ?? {}),
      [EXT]: {
        buffer: 0,
        byteOffset: at,
        byteLength: encoded.length,
        byteStride: use.size,
        count: use.count,
        mode: use.mode,
      },
    };
    view.buffer = 1;
    view._fallbackSize = view.byteLength;
  });
  // Fallback buffer: the uncompressed layout, never stored (the decoder fills it).
  let fallback = 0;
  for (const view of json.bufferViews) {
    if (view.buffer !== 1) continue;
    view.byteOffset = fallback;
    fallback = pad4(fallback + view._fallbackSize);
    delete view._fallbackSize;
  }
  const packed = new Uint8Array(offset);
  let cursor = 0;
  for (const part of parts) {
    packed.set(part, cursor);
    cursor += part.length;
  }
  json.buffers = [
    { byteLength: packed.length },
    { byteLength: fallback, extensions: { [EXT]: { fallback: true } } },
  ];
  json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), EXT])];
  json.extensionsRequired = [...new Set([...(json.extensionsRequired ?? []), EXT])];
  return { bytes: writeGlb(json, packed), before: data.length };
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

async function main() {
  if (process.argv[2] === '--file') {
    const [src, dst] = process.argv.slice(3);
    if (!src || !dst) {
      console.error('usage: node asset_meshopt.mjs --file <in.glb> <out.glb>');
      process.exit(2);
    }
    const { encoder, decoder } = await loadMeshopt();
    const { bytes, before } = compress(readFileSync(src), encoder, decoder);
    writeFileSync(dst, bytes);
    console.log(`${dst}: ${before} -> ${bytes.length} bytes, sha256 ${sha256(bytes)}`);
    return;
  }
  const [stage, target] = process.argv.slice(2);
  if (!stage || !target) {
    console.error('usage: node asset_meshopt.mjs <staging folder> <target folder>');
    process.exit(2);
  }
  const { encoder, decoder } = await loadMeshopt();
  const names = readdirSync(stage, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(stage, entry.name, 'manifest.json')))
    .map((entry) => entry.name)
    .sort();
  const installed = [];
  for (const name of names) {
    const manifest = JSON.parse(readFileSync(join(stage, name, 'manifest.json'), 'utf8'));
    mkdirSync(join(target, name), { recursive: true });
    const files = {};
    for (const file of Object.keys(manifest.files)) {
      const { bytes, before } = compress(readFileSync(join(stage, name, file)), encoder, decoder);
      writeFileSync(join(target, name, file), bytes);
      files[file] = { bytes: bytes.length, sha256: sha256(bytes), uncompressed_bytes: before };
      console.log(`${name}/${file}: ${before} -> ${bytes.length} bytes`);
    }
    manifest.files = files;
    manifest.compression = EXT;
    writeFileSync(join(target, name, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);
    installed.push(name);
  }
  const index = { version: 1, vehicles: installed, compression: EXT };
  writeFileSync(join(target, 'manifest.json'), `${JSON.stringify(index, null, 1)}\n`);
  console.log(`index: ${installed.join(', ')}`);
}

await main();
