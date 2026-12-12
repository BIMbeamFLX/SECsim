/**
 * GLSL of the building facades: walls with recessed windows, shutters, balconies, shop fronts
 * and weathering, painted per pixel from per-vertex parameters. Openings are drawn with
 * parallax: the glass sits behind the wall plane, a room behind the glass.
 */

import { signGlyphs } from './signGlyphs';

const signs = ['CAFÉ', 'PÃO', 'BAR', 'ARTE'];
const signRows = signs.flatMap(word => Array.from({ length: 9 }, (_, row) => {
  const bits = Array.from(word, letter => {
    if (row < 7) return signGlyphs[letter.normalize('NFD')[0]][6 - row];
    if (letter === 'É') return row === 8 ? '00010' : '00100';
    if (letter === 'Ã') return row === 8 ? '01001' : '10110';
    return '00000';
  }).join('0');
  return parseInt(Array.from(bits).reverse().join(''), 2);
}));

/**
 * Wall shading; needs the declarations of material.ts in front of it. With SEC_FACADE_LITE
 * (the low tier) the weathering noise is flat (secWearNoise, secWearFbm), walls read one
 * texture, interiors use a projected rear wall, peeled plaster and fortress rock are left out: on
 * D3D every branch with a texture read runs for every pixel, so these are compiled away.
 */
export const FACADE_GLSL = /* glsl */ `
const int secSignRows[36] = int[36](${signRows.join(', ')});
float secSignInk(int word, vec2 uv, vec2 footprint) {
  if (uv.x < 0.0 || uv.x >= 23.0 || uv.y < 0.0 || uv.y >= 9.0) return 0.0;
  ivec2 cell = ivec2(floor(uv));
  int row = secSignRows[word * 9 + cell.y];
  float bit = float((row >> cell.x) & 1);
  return bit * (1.0 - smoothstep(0.45, 1.75, max(footprint.x, footprint.y)));
}

/** Offset on a plane depth metres behind the wall as seen through the wall plane. */
vec2 secInto(float depth) {
  return -secVt.xy / max(secVt.z, 0.2) * depth;
}
/** Share of sunlight that reaches a point depth metres behind the opening lo..hi. */
float secSunThrough(vec2 q, vec2 lo, vec2 hi, float depth, vec2 fw) {
  if (secSt.z <= 0.03) return 1.0;
  vec2 exit = q + secSt.xy / secSt.z * depth;
  return secRect(exit, lo, hi, fw + 0.03);
}
/** Offset to the point whose shadow falls here, for something standing height proud. */
vec2 secShade(float height) {
  return secSt.xy / max(secSt.z, 0.12) * height;
}

/** Colour of the room seen through a window at pc; the room spans lo..hi and is depth deep. */
vec3 secRoom(vec2 pc, vec2 lo, vec2 hi, float depth, float id, vec2 footprint) {
  #ifdef SEC_FACADE_LITE
  float pick = secHash12(vec2(id, 3.1));
  vec3 paint = mix(vec3(0.8, 0.74, 0.62), vec3(0.62, 0.7, 0.74), pick);
  vec2 rear = (pc + secInto(depth) - lo) / (hi - lo);
  vec2 aa = max(footprint / (hi - lo), vec2(0.001));
  float back = secRect(rear, vec2(0.0), vec2(1.0), aa);
  float doorX = mix(0.24, 0.76, step(0.5, pick));
  float leaf = secRect(rear, vec2(doorX - 0.14, 0.0), vec2(doorX + 0.14, 0.75), aa);
  vec3 side = paint * mix(0.75, 0.45, clamp((pc.y - lo.y) / (hi.y - lo.y), 0.0, 1.0));
  return mix(side, mix(paint, vec3(0.37, 0.255, 0.17), leaf) * 0.4, back);
  #else
  vec3 d = vec3(-secVt.xy, max(secVt.z, 0.05));
  vec2 dir = mix(vec2(-1.0), vec2(1.0), step(0.0, d.xy)) * max(abs(d.xy), vec2(1e-4));
  vec2 edge = mix(lo, hi, step(0.0, dir));
  vec2 t2 = (edge - pc) / dir;
  float tz = depth / d.z;
  float t = min(min(t2.x, t2.y), tz);
  vec3 hit = vec3(pc + dir * t, d.z * t);
  float pick = secHash12(vec2(id, 3.1));
  vec3 paint = mix(vec3(0.8, 0.74, 0.62), vec3(0.62, 0.7, 0.74), pick);
  paint = mix(paint, vec3(0.82, 0.8, 0.76), step(0.6, secHash12(vec2(id, 8.3))));
  vec3 col;
  if (t >= tz) {
    vec2 b = (hit.xy - lo) / (hi - lo);
    vec2 aa = max(footprint / (hi - lo), vec2(0.001));
    vec2 door = b - vec2(mix(0.24, 0.76, step(0.5, pick)), 0.0);
    float casing = secRect(door, vec2(-0.14, -1.0), vec2(0.14, 0.75), aa);
    float leaf = secRect(door, vec2(-0.126, -1.0), vec2(0.126, 0.735), aa);
    col = mix(paint, vec3(0.21, 0.135, 0.08), casing);
    col = mix(col, vec3(0.37, 0.255, 0.17), leaf);
    // A matted coastal print hangs opposite the door on the rear wall.
    vec2 art = b - vec2(mix(0.72, 0.28, step(0.5, pick)), 0.55);
    float frame = secRect(art, vec2(-0.145, -0.115), vec2(0.145, 0.115), aa);
    float mat = secRect(art, vec2(-0.137, -0.107), vec2(0.137, 0.107), aa);
    float paper = secRect(art, vec2(-0.117, -0.087), vec2(0.117, 0.087), aa);
    float ridge = 0.045 - abs(art.x + 0.08) * 0.64;
    vec3 ink = mix(vec3(0.13, 0.28, 0.27), vec3(0.75, 0.62, 0.45),
      smoothstep(ridge - aa.y, ridge + aa.y, art.y));
    ink = mix(vec3(0.19, 0.40, 0.53), ink, smoothstep(-0.038 - aa.y, -0.038 + aa.y, art.y));
    col = mix(mix(mix(col, vec3(0.21, 0.14, 0.09), frame), vec3(0.83, 0.8, 0.71), mat), ink, paper);
  } else if (t2.x < t2.y) {
    col = paint * 0.8;
  } else {
    col = dir.y > 0.0 ? vec3(0.82) : vec3(0.34, 0.25, 0.17);
  }
  return col * mix(1.0, 0.4, clamp(hit.z / depth, 0.0, 1.0));
  #endif
}

/** Glazed wall tiles: blue pattern on white, 14 cm. */
vec3 secAzulejo(vec2 p, float px) {
  vec2 cell = p / 0.14;
  vec2 t = fract(cell) - 0.5;
  float d = abs(t.x) + abs(t.y);
  float c = length(t);
  // Filter the fine cobalt lines before a tile falls below four screen pixels.
  float fw = clamp(px / 0.14, 0.008, 0.25);
  float diamond = smoothstep(0.43 - fw, 0.43 + fw, d);
  float ring = 1.0 - smoothstep(0.045 - fw, 0.045 + fw, abs(c - 0.2));
  float blue = max(diamond, max(ring, 1.0 - smoothstep(0.07 - fw, 0.07 + fw, c)));
  float grout = smoothstep(0.47 - fw, 0.47 + fw, max(abs(t.x), abs(t.y)));
  vec3 chalk = vec3(0.84, 0.84, 0.77);
  vec3 cobalt = vec3(0.12, 0.24, 0.40);
  vec3 col = mix(mix(chalk, cobalt, blue), vec3(0.55, 0.55, 0.51), grout);
  return mix(col, mix(chalk, cobalt, 0.68), smoothstep(0.07, 0.27, px / 0.14));
}

/** A second family of Rua de Santa Maria paintings. Work in metres to keep the rosette round. */
vec3 secPaintedTileDoor(vec2 uv, vec2 size, float px) {
  vec2 p = (uv - 0.5) * size;
  vec3 cobalt = vec3(0.022, 0.096, 0.26);
  vec3 ivory = vec3(0.91, 0.83, 0.66);
  vec3 tile = secAzulejo(p * 0.72, px * 0.72);
  float rim = min(0.5 * size.x - abs(p.x), 0.5 * size.y - abs(p.y));
  tile = mix(cobalt, tile, smoothstep(0.05 - px, 0.05 + px, rim));
  vec2 q = p / size.x;
  float aa = max(0.002, px / size.x);
  float r = length(q);
  // Mirror the painted petals across the four axes and their diagonals.
  vec2 folded = vec2(max(abs(q.x), abs(q.y)), min(abs(q.x), abs(q.y)));
  vec2 petal = (folded - vec2(0.207, 0.0)) * vec2(0.58, 1.0);
  float flower = 1.0 - smoothstep(0.073 - aa, 0.073 + aa, length(petal));
  vec3 ink = mix(ivory, cobalt, max(flower, smoothstep(0.36 - aa, 0.36 + aa, r)));
  ink = mix(vec3(0.94, 0.40, 0.035), ink, smoothstep(0.094 - aa, 0.094 + aa, r));
  return mix(ink, tile, smoothstep(0.405 - aa, 0.405 + aa, r));
}

void secPlaster(float along, float y, float seed, float age, vec3 tint) {
  float eaveY = vSecParams.x;
  vec2 puv = vec2(along + fract(seed * 0.137) * 9.0, y) * uScale.x;
  vec3 tex = texture2D(uWallMap, puv).rgb;
  vec3 mean = max(textureLod(uWallMap, vec2(0.5), 12.0).rgb, vec3(0.05));
  vec3 rel = clamp(tex / mean, 0.0, 1.6);
  #ifdef SEC_FACADE_LITE
  // Broad overlapping limewash passes remain visible when normal/ORM maps are disabled.
  float wash = secNoise2(vec2(along * 0.22 + seed, y * 0.39));
  secAlbedo = tint * rel * mix(vec3(0.82, 0.80, 0.77), vec3(1.03, 1.025, 1.0), wash);
  secRough = 0.9;
  secMapN = vec3(0.0, 0.0, 1.0);
  #else
  vec3 orm = texture2D(uWallOrm, puv).rgb;
  vec3 col = tint * rel * mix(1.0, orm.r, 0.6);
  float blotch = secWearFbm(vec2(along * 0.31 + seed, y * 0.31));
  col *= mix(vec3(1.04, 1.03, 1.01), vec3(0.91, 0.89, 0.86), blotch * (0.55 + 0.45 * age));
  col *= 1.0 + 0.05 * (secWearNoise(vec2(along * 0.9 + seed, y * 0.9)) - 0.5);
  float run = 0.65 * secWearNoise(vec2(along * 1.7 + seed, y * 0.11)) +
    0.35 * secWearNoise(vec2(along * 4.3 + seed, y * 0.2));
  float below = max(eaveY - y, 0.0);
  vec3 grime = vec3(0.34, 0.33, 0.29);
  float patchy = smoothstep(0.35, 0.7, secWearNoise(vec2(along * 0.33 + seed * 2.0, 1.5)));
  float streak = age * 0.4 * exp(-below * 0.8) * smoothstep(0.55, 0.9, run) * patchy;
  col = mix(col, col * grime, streak);
  secAlbedo = col;
  secRough = clamp(orm.g + 0.1, 0.0, 1.0);
  secMapN = texture2D(normalMap, puv).xyz * 2.0 - 1.0;
  #endif
}

/** Dressed basalt blocks; detail fades the joints out with distance. */
vec3 secBasalt(vec2 p, float detail) {
  vec2 cell = vec2(p.x * 2.2 + step(1.0, mod(p.y * 3.0, 2.0)) * 0.5, p.y * 3.0);
  float shade = secHash12(floor(cell));
  vec2 f = fract(cell);
  float joint = smoothstep(0.0, 0.035, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
  #ifdef SEC_FACADE_LITE
  vec3 col = SEC_BASALT;
  #else
  float grain = texture2D(uWallOrm, p * 1.7).g;
  vec3 col = SEC_BASALT * (0.75 + 0.5 * grain);
  #endif
  return col * mix(1.0, (0.84 + 0.32 * shade) * (0.62 + 0.38 * joint), detail);
}

/** Basalt rubble in mortar from the stone texture. */
vec3 secRubble(vec2 p) {
  vec3 tex = texture2D(uStoneMap, p * uScale.y).rgb;
  vec3 mean = max(textureLod(uStoneMap, vec2(0.5), 12.0).rgb, vec3(0.03));
  float lum = dot(tex, vec3(0.3333)) / dot(mean, vec3(0.3333));
  return mix(vec3(0.16, 0.155, 0.15), tex * 0.5, 0.3) * clamp(lum, 0.3, 2.2);
}

void secWall(float along, float y, vec2 fw) {
  float eaveY = vSecParams.x;
  float fh = max(vSecParams.y, 2.0);
  float len = vSecParams.z;
  float groundMean = vSecParams.w;
  float ground = groundMean + (vSecAccent.a * 255.0 - 128.0) / 16.0;
  int packed = int(vSecStyle.x + 0.5);
  int facade = (packed / 16) & 7;
  bool cornerA = (packed & 128) != 0;
  bool cornerB = (packed & 256) != 0;
  float levels = floor(vSecStyle.y + 0.5);
  int flags = int(vSecStyle.z + 0.5);
  float seed = secSeed();
  float age = vSecTint.a;
  vec3 wall = secLin(vSecTint.rgb);
  vec3 accent = secLin(vSecAccent.rgb);
  bool basaltFrames = (flags & 1) != 0;
  bool shutters = (flags & 2) != 0;
  bool quoins = (flags & 8) != 0;
  bool basaltSocle = (flags & 16) != 0;
  bool shops = (flags & 32) != 0;
  bool tower = (flags & 64) != 0;
  bool azulejo = (flags & 512) != 0;
  bool fort = (flags & 1024) != 0;
  bool rubble = (flags & 2048) != 0;

  float bays = floor(vSecBay.x + 0.5);
  float margin = vSecBay.y / 32.0;
  float winW = vSecBay.z / 64.0;
  int bits = int(vSecBay.w + 0.5);
  int balMode = bits & 3;
  bool geo = (bits & 4) != 0;
  bool front = (bits & 8) != 0;
  float doorBay = float(bits / 16) - 1.0;

  float r2 = secHash12(vec2(seed, 9.2));
  float r3 = secHash12(vec2(seed, 23.1));
  float r4 = secHash12(vec2(seed, 57.9));
  float edgeId = floor(len * 16.0 + 0.5) * 0.37 + seed;
  float px = max(fw.x, fw.y);
  float detail = 1.0 - smoothstep(0.04, 0.22, px);
  float below = eaveY - y;
  float floorY = eaveY - levels * fh;
  float above = y - ground;
  vec3 col = secAlbedo;
  vec3 stone = secBasalt(vec2(along, y), detail);
  vec3 trimCol = basaltFrames ? stone : mix(wall, vec3(0.82), 0.6) * 1.02;
  float glass = 0.0;
  float smooth_ = 0.0;
  vec3 emissive = vec3(0.0);
  float sunOcc = 1.0;
  float ao = 1.0;
  vec2 tilt = vec2(0.0);
  bool sunny = secSt.z > 0.03;

  bool tileDado = (flags & 4096) != 0;
  if (tileDado) {
    float top = floor(ground * 2.0) * 0.5 + 2.3;
    float tiled = 1.0 - smoothstep(top - fw.y, top + fw.y, y);
    vec3 tile = secAzulejo(vec2(along, y) * 0.67, px * 0.67);
    float coping = secSpan(y, top - 0.12, top, fw.y);
    col = mix(col, mix(tile, vec3(0.045, 0.11, 0.20), coping), tiled);
    smooth_ = 0.42 * tiled;
  } else if (azulejo) {
    col = secAzulejo(vec2(along, y), px) * (0.9 + 0.2 * secWearNoise(vec2(along, y) * 0.7));
    smooth_ = 0.7;
  }
  #ifndef SEC_FACADE_LITE
  if (age > 0.7 && !azulejo && !tower) {
    float peel = secWearFbm(vec2(along * 0.45 + seed * 3.0, y * 0.45));
    float low = exp(-max(above, 0.0) * 0.5);
    float level = peel + 0.14 * low - 0.1 * (1.0 - (age - 0.7) * 3.3);
    float bare = smoothstep(0.7, 0.708, level);
    vec3 under = secRubble(vec2(along, y)) * 1.5;
    col *= 1.0 - 0.25 * smoothstep(0.69, 0.7, level + 0.012) * (1.0 - bare) * detail;
    col = mix(col, under, bare * detail);
  }
  #endif
  if (fort) {
    #ifndef SEC_FACADE_LITE
    float rock = smoothstep(2.6, 0.4, above + 2.0 * (secWearFbm(vec2(along * 0.2, seed)) - 0.5));
    col = mix(col, secRubble(vec2(along, y)) * 1.2, rock * 0.85);
    #endif
    float cord = secSpan(below, -0.06, 0.2, fw.y);
    col = mix(col, vec3(0.8, 0.78, 0.72), cord);
    if (sunny) sunOcc *= 1.0 - 0.7 * secSpan(below - secShade(0.12).y, -0.06, 0.2, fw.y) *
      (1.0 - cord);
    float wash = secWearNoise(vec2(along * 0.7 + seed, y * 0.08)) * 0.6 +
      secWearNoise(vec2(along * 2.3, y * 0.3 + seed)) * 0.4;
    col *= 1.0 - 0.14 * smoothstep(0.35, 0.8, wash) - 0.1 * exp(-max(below, 0.0) * 0.5);
  }
  if (!tower && !fort) {
    float socleH = facade == 0 ? 0.75 : 0.45;
    float socle = secSpan(above, -50.0, socleH, fw.y);
    vec3 paint = r3 < 0.4 ? mix(accent, wall, 0.45) : mix(wall * 0.55, vec3(0.22), 0.3);
    vec3 socleCol = basaltSocle ? stone : paint;
    #ifndef SEC_FACADE_LITE
    if (rubble) socleCol = secRubble(vec2(along, y));
    #endif
    col = mix(col, socleCol, socle);
    if (sunny && basaltSocle) {
      sunOcc *= 1.0 - 0.5 * secSpan(above + secShade(0.03).y, socleH - 0.04, socleH, fw.y) *
        detail;
    }
    float damp = (0.12 + 0.35 * age) * exp(-max(above - socleH, 0.0) * 1.5) *
      (0.5 + secWearNoise(vec2(along * 1.3, seed)));
    col = mix(col, col * vec3(0.5, 0.48, 0.42), clamp(damp, 0.0, 1.0) * (1.0 - socle));
    col = mix(col, vec3(0.15, 0.135, 0.115), 0.5 * exp(-max(above, 0.0) * 5.0));
  }
  if (quoins && len > 2.0) {
    float course = floor(y * 3.0);
    float wq = mod(course, 2.0) < 0.5 ? 0.5 : 0.32;
    wq = mix(0.41, wq, detail);
    float q = max(
      secSpan(along, 0.0, wq, fw.x) * float(cornerA),
      secSpan(along, len - wq, len, fw.x) * float(cornerB)
    );
    float bed = fract(y * 3.0);
    float joint = smoothstep(0.0, 0.05, min(bed, 1.0 - bed));
    #ifdef SEC_FACADE_LITE
    vec3 block = SEC_BASALT;
    #else
    vec3 block = SEC_BASALT * (0.75 + 0.5 * texture2D(uWallOrm, vec2(along, y) * 1.7).g);
    #endif
    block *= mix(1.0, (0.86 + 0.3 * secHash12(vec2(course, seed))) *
      (0.65 + 0.35 * joint), detail);
    col = mix(col, block, q);
  }
  if (facade != 3 && !tower) {
    float upper = secSpan(below, 0.0, 0.14, fw.y);
    float lower = secSpan(below, 0.14, 0.3, fw.y);
    col = mix(col, trimCol, upper);
    col = mix(col, trimCol * 0.86, lower);
    if (sunny) {
      float sh = secSpan(below - secShade(0.1).y, 0.0, 0.3, fw.y) * (1.0 - upper - lower);
      sunOcc *= 1.0 - 0.8 * clamp(sh, 0.0, 1.0);
    }
    ao *= 1.0 - 0.3 * exp(-max(below - 0.3, 0.0) * 5.0) * step(0.3, below);
    if (quoins && levels > 1.5 && facade == 0) {
      float mid = floorY + fh - y;
      float band = secSpan(mid, -0.07, 0.07, fw.y);
      col = mix(col, trimCol, band * detail);
      if (sunny) sunOcc *= 1.0 - 0.6 * secSpan(mid - secShade(0.05).y, -0.07, 0.07, fw.y) *
        (1.0 - band) * detail;
    }
  }

  float fi = floor(below / fh);
  float cy = (fi + 1.0) * fh - below;
  bool inFloors = below > 0.0 && fi < levels - 0.5;
  bool groundFloor = fi > levels - 1.5;
  bool doorOk = abs(groundMean - floorY) < 0.9;

  // The story door occupies an entire ground-floor opening, including its painted shutters.
  if (groundFloor && bays >= 1.0 && abs(y - uFlatEntrance.y) < fh + 1.0) {
    float width = (len - 2.0 * margin) / bays;
    float offset = (fract((along - margin) / width) - 0.5) * width;
    vec2 centre = vSecWorldPos.xz - offset * vec2(vSecWorldNormal.z, -vSecWorldNormal.x);
    if (distance(centre, uFlatEntrance.xz) < min(1.2, width * 0.5)) bays = 0.0;
  }

  if (facade == 0 && inFloors && bays >= 1.0) {
    float bw = (len - 2.0 * margin) / bays;
    float bi = clamp(floor((along - margin) / bw), 0.0, bays - 1.0);
    float cx = along - margin - (bi + 0.5) * bw;
    vec2 p = vec2(cx, cy);
    vec2 period = vec2(bw, fh);
    vec2 wid = vec2(bi + edgeId * 3.1, fi + seed * 0.77);
    float wr = secHash12(wid);
    float wr2 = secHash12(wid + 41.3);
    float wr3 = secHash12(wid + 87.1);
    float ww = min(winW, bw - 0.5);
    float wh = min(mix(1.45, 1.8, r2), fh - 1.3);
    float sill = 0.92;
    float recess = 0.17;
    bool balcony = balMode != 0 && !groundFloor && (balMode == 1 || mod(bi, 2.0) < 0.5);
    bool door = groundFloor && doorOk && abs(bi - doorBay) < 0.5;
    bool shop = shops && groundFloor && doorOk && !door;
    if (balcony) {
      sill = 0.14;
      wh = min(2.25, fh - 0.7);
    }
    if (door) {
      sill = 0.03;
      wh = min(2.3, fh - 0.45);
      ww = min(1.12, bw - 0.5);
      recess = 0.24;
    }
    if (shop) {
      sill = 0.5;
      wh = min(1.95, fh - 1.25);
      ww = min(bw - 0.55, 3.0);
      recess = 0.22;
    }
    recess *= detail;
    vec2 lo = vec2(-0.5 * ww, sill);
    vec2 hi = vec2(0.5 * ww, sill + wh);
    float fr = basaltFrames ? 0.14 : 0.1;
    vec2 flo = lo - fr;
    vec2 fhi = hi + vec2(fr, fr + 0.03);
    float open = secRectP(p, lo, hi, fw, period);
    float frame = secRectP(p, flo, fhi, fw, period);
    float sillLip = 0.0;
    if (!door && !balcony) {
      vec2 sillLo = vec2(flo.x - 0.08, flo.y - 0.055);
      vec2 sillHi = vec2(fhi.x + 0.08, flo.y + 0.075);
      sillLip = secRect(p, sillLo, sillHi, fw) * detail;
      frame = max(frame, sillLip);
      // A handspan of basalt projects beyond the render. Sun follows actual solar azimuth.
      ao *= 1.0 - 0.32 * secRect(p, sillLo - vec2(0.0, 0.10), sillHi, fw + 0.06) * detail;
      if (sunny) sunOcc *= 1.0 - 0.65 * secRect(p + secShade(0.14), sillLo, sillHi, fw + 0.035) *
        (1.0 - sillLip) * detail;
    }
    float signBay = floor((bays - 1.0) * 0.5);
    if (signBay == doorBay) signBay = mod(signBay + 1.0, bays);
    if (shop && bi == signBay && cy > hi.y + 0.2 && cy < hi.y + 0.78) {
      int word = min(3, int(r3 * 4.0));
      float width = word == 1 || word == 2 ? 17.0 : 23.0;
      float unit = min(0.043, (ww - 0.18) / (width + 3.0));
      vec2 centre = vec2(cx, cy - hi.y - 0.49);
      vec2 extent = unit * vec2(width * 0.5 + 1.6, 6.0);
      float board = secRect(centre, -extent, extent, fw) * detail;
      vec3 enamel = word == 0 ? vec3(0.23, 0.045, 0.028) : mix(accent, vec3(0.045), 0.35);
      vec2 uv = centre / unit + vec2(width * 0.5, 4.5);
      float ink = secSignInk(word, uv, fw / unit);
      vec2 rim = extent - vec2(0.024);
      float edge = 1.0 - secRect(centre, -rim, rim, fw);
      col = mix(col, mix(enamel, vec3(0.91, 0.80, 0.56), max(ink, 0.65 * edge)), board);
      // Warm lettering and a little reflected light on the enamel after sunset.
      emissive += vec3(1.0, 0.67, 0.31) * (0.022 + 0.44 * ink) * board * uLit;
    }
    if (sunny) {
      vec2 ps = p + secShade(0.045);
      sunOcc *= 1.0 - 0.8 * secRect(ps, flo, fhi, fw) * (1.0 - frame) * detail;
    }
    col = mix(col, trimCol, frame);
    float bevel = secSpan(cy, flo.y + 0.025, flo.y + 0.075, fw.y);
    col *= 1.0 + sillLip * (0.22 * bevel - 0.10 * (1.0 - bevel));
    float under = secSpan(cx, lo.x, hi.x, fw.x) * step(cy, flo.y);
    under *= exp(-max(flo.y - cy, 0.0) * 1.4);
    col = mix(col, col * vec3(0.4, 0.39, 0.35),
      age * 0.55 * under * secWearNoise(vec2(along * 9.0, seed)) * detail);

    if (open > 0.0) {
      vec2 pg = p + secInto(recess);
      float inG = secRect(pg, lo, hi, fw);
      float gl = open * inG;
      float reveal = open * (1.0 - inG);
      vec2 q = clamp((pg - lo) / (hi - lo), 0.0, 1.0);
      vec3 inner = SEC_GLASS;
      float isGlass = 1.0;
      float lit = step(wr, uLit * (0.35 + 1.3 * r4 * r4));
      vec3 warm = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.8, 0.5), wr2);
      if (wr3 > 0.94) warm = vec3(0.5, 0.68, 1.0);
      vec3 em = vec3(0.0);
      vec2 roomLo = vec2(-0.5 * bw, 0.0);
      vec2 roomHi = vec2(0.5 * bw, fh - 0.28);
      if (door) {
        float top = step(0.84, q.y) * step(2.2, wh);
        vec2 panel = abs(fract(q * vec2(2.0, 3.0 / 0.84)) - 0.5);
        float inset = 1.0 - smoothstep(0.34, 0.4, max(panel.x, panel.y));
        float split = secSpan(pg.x, -0.012, 0.012, fw.x);
        inner = accent * (0.7 + 0.3 * r2) * mix(1.0, 0.7 + 0.3 * inset, detail);
        if (front && wr3 < 0.35) {
          vec2 scale = vec2(ww, wh * 0.84);
          vec3 tiles = secPaintedTileDoor(vec2(q.x, q.y / 0.84), scale, px);
          inner = mix(inner, tiles * mix(0.78, 1.0, inset), detail);
        } else if (front) {
          // Original painted doors on Rua de Santa Maria. Position the seascape on the
          // recessed timber, so its grain, central seam, doorknob and transom stay intact.
          vec2 uv = vec2(q.x, q.y / 0.84);
          float aa = clamp(px / ww, 0.003, 0.06);
          vec3 sky = mix(vec3(0.99, 0.55, 0.17), vec3(0.055, 0.28, 0.56), wr);
          vec3 mural = mix(vec3(1.0, 0.77, 0.41), sky, smoothstep(0.3, 1.0, uv.y));
          float u = mix(uv.x, 1.0 - uv.x, step(0.5, wr2));
          float disc = length(vec2(u - 0.73, (uv.y - 0.74) * 1.7));
          mural = mix(mural, vec3(1.0, 0.88, 0.52), 1.0 - smoothstep(0.14-aa, 0.14+aa, disc));
          float cape = 0.71 - u * 0.43 - 0.08 * abs(u - 0.32) + 0.035 * sin(20.0 * u + wr);
          mural = mix(mural, vec3(0.034, 0.155, 0.14), 1.0 - smoothstep(cape-aa, cape+aa, uv.y));
          float wave = uv.y + 0.028 * sin(u * 8.0 + uv.y * 12.0 + wr3 * 5.0);
          float foam = smoothstep(0.74, 0.94, fract(wave * 9.0));
          vec3 water = mix(vec3(0.015, 0.08, 0.24), vec3(0.08, 0.68, 0.65), wave * 2.1);
          mural = mix(mural, water + foam * 0.23, 1.0 - smoothstep(0.42-aa, 0.42+aa, wave));
          if (wr3 > 0.66) {
            // A little fishing boat stands out against the headland.
            vec2 boat = vec2(u - 0.49, (uv.y - 0.24) * 1.7);
            float hull = max(abs(boat.y) - 0.05, abs(boat.x) - 0.24 - boat.y);
            float sail = max(0.065 - boat.y, abs(boat.x) + 0.45 * boat.y - 0.25);
            float gap = 1.0 - smoothstep(0.014 - aa, 0.014 + aa, abs(boat.x));
            float canvas = 1.0 - smoothstep(-aa, aa, sail);
            mural = mix(mural, vec3(0.85, 0.086, 0.022), 1.0 - smoothstep(-aa, aa, hull));
            mural = mix(mural, vec3(1.0, 0.95, 0.74), canvas * (1.0 - gap));
          }
          inner = mix(inner, mural * mix(0.8, 1.0, inset), detail);
        }
        inner = mix(inner, accent * 0.3, split * detail);
        float knob = step(length(vec2(pg.x - 0.07, pg.y - sill - 1.02)), 0.035) * detail;
        inner = mix(inner, vec3(0.7, 0.55, 0.25), knob);
        inner = mix(inner, SEC_GLASS, top);
        isGlass = top;
        em = warm * top * step(wr, uLit * 1.4) * 0.6;
      } else if (shop) {
        float rim = 1.0 - secRect(pg, lo + 0.05, hi - 0.05, fw);
        float bars = secSpan(abs(fract(pg.x / 1.35 + 0.5) - 0.5) * 1.35, 0.0, 0.025, fw.x);
        float sash = max(rim, bars) * detail;
        vec3 room = secRoom(pg, roomLo, roomHi, 5.0, wr * 91.0, fw);
        // A timber counter behind the glass slides past the mullions as the player walks.
        vec2 display = pg + secInto(0.32 * detail);
        float counterY = 1.08;
        float counter = 1.0 - smoothstep(counterY - fw.y, counterY + fw.y, display.y);
        float slot = display.x * 3.0 + wr * 5.0;
        float stock = secHash12(vec2(floor(slot), edgeId));
        float top = counterY + 0.14 + 0.25 * stock;
        float shoulder = smoothstep(top - 0.11, top - 0.075, display.y);
        float width = mix(0.085, 0.032, shoulder);
        float stockMask = (1.0 - smoothstep(width - fw.x, width + fw.x, abs(fract(slot) - 0.5) / 3.0))
          * secSpan(display.y, counterY, top, fw.y) * step(0.38, stock);
        vec3 stockTint = mix(vec3(0.12, 0.28, 0.19), vec3(0.52, 0.22, 0.07), stock);
        int shopType = min(3, int(r3 * 4.0));
        if (shopType == 1) {
          vec2 loaf = vec2((fract(slot * 0.5) - 0.5) * 2.8, (display.y - counterY) * 6.5);
          stockMask = (1.0 - smoothstep(0.9, 1.1 + px * 6.5, dot(loaf, loaf))) * step(counterY, display.y);
          stockTint = vec3(0.62, 0.31, 0.10);
        } else if (shopType == 3) {
          vec2 art = display - vec2((wr3 - 0.5) * ww, counterY + 0.58);
          stockMask = secRect(art, vec2(-0.31, -0.24), vec2(0.31, 0.24), fw);
          stockTint = mix(vec3(0.12), accent, secRect(art, vec2(-0.28, -0.21), vec2(0.28, 0.21), fw));
        } else {
          float bx = (fract(slot) - 0.5) / 3.0;
          float belly = clamp(1.0 - abs(bx) / width, 0.0, 1.0);
          float label = secSpan(display.y, counterY + 0.05, top - 0.13, fw.y)
            * secSpan(bx, -0.062, 0.057, fw.x);
          stockTint *= 0.45 + 0.75 * belly;
          stockTint = mix(stockTint, vec3(0.78, 0.68, 0.48) * (0.65 + 0.35 * belly), label);
          stockTint += vec3(0.24) * secSpan(bx, -width * 0.68, -width * 0.50, fw.x);
        }
        vec2 lamp = (display - vec2((wr2 - 0.5) * ww, hi.y)) * vec2(1.25, 0.72);
        room = mix(room, vec3(0.085, 0.046, 0.024), counter * detail);
        room = mix(room, stockTint * 0.55, stockMask * detail);
        room *= mix(1.0, 0.38 + 0.78 / (1.0 + dot(lamp, lamp)), detail);
        float shopLit = step(wr, uLit * 2.3);
        inner = mix(room * 0.24, vec3(0.05), sash);
        isGlass = 1.0 - sash;
        em = room * mix(vec3(1.0, 0.9, 0.75), warm, 0.4) * shopLit * 0.36 * (1.0 - sash);
      } else if (shutters && wr2 < 0.16) {
        float slat = fract(pg.y * 14.0);
        float resolved = 1.0 - smoothstep(0.022, 0.071, fw.y);
        inner = accent * mix(0.86, 0.6 + 0.4 * smoothstep(0.0, 0.5, slat), resolved);
        inner = mix(inner, accent * 0.4, secSpan(pg.x, -0.012, 0.012, fw.x) * detail);
        tilt.y += (slat - 0.5) * 0.7 * resolved * gl;
        isGlass = 0.0;
      } else {
        float rows = wh > 1.9 ? 4.0 : 3.0;
        float paneH = wh / rows;
        float rim = 1.0 - secRect(pg, lo + 0.055, hi - 0.055, fw);
        float mull = secSpan(pg.x, -0.028, 0.028, fw.x);
        float by = abs(fract(q.y * rows) - 0.5) * paneH;
        float bars = secSpan(by, 0.5 * paneH - 0.014, 0.5 * paneH, fw.y);
        float sash = clamp(max(rim, max(mull, bars)), 0.0, 1.0) * detail;
        vec3 sashCol = r4 < 0.72 ? vec3(0.8, 0.79, 0.75) : accent * 0.9;
        vec2 pc = pg + secInto(0.08 * detail);
        vec2 qc = (pc - lo) / (hi - lo);
        float curtain = 0.0;
        if (wr2 > 0.3 && wr2 < 0.58) {
          curtain = step(0.5 - (0.12 + 0.3 * wr3), abs(qc.x - 0.5)) * 0.95;
        } else if (wr2 >= 0.58 && wr2 < 0.8) {
          curtain = 0.7;
        } else if (wr2 >= 0.8) {
          curtain = step(1.0 - (0.25 + 0.6 * wr3), qc.y) * 0.95;
        }
        float folds = 0.82 + 0.18 * sin(qc.x * ww * 55.0 + wr * 20.0);
        vec3 cloth = mix(vec3(0.86, 0.84, 0.78), vec3(0.8, 0.7, 0.55), step(0.85, wr3)) * folds;
        vec3 room = secRoom(pg, roomLo, roomHi, 3.4, wr * 77.0, fw);
        vec3 behind = mix(room * 0.12, cloth * 0.5, curtain);
        inner = mix(behind, sashCol, sash);
        isGlass = 1.0 - sash;
        em = warm * lit * mix(room * 1.1, cloth * 0.75, curtain) * (1.0 - sash * 0.9);
        vec2 pane = floor(vec2(step(0.0, pg.x), q.y * rows)) + wid;
        tilt += (secHash22(pane) - 0.5) * 0.05 * detail * gl;
      }
      // The lintel and jambs exclude part of the sky from the glass and paint beneath them.
      float jamb = min(pg.x - lo.x, hi.x - pg.x);
      float headShade = 1.0 - smoothstep(0.0, 0.27, hi.y - pg.y);
      float sideShade = 1.0 - smoothstep(0.0, 0.105, jamb);
      inner *= 1.0 - (0.40 * headShade + 0.18 * sideShade) * detail;
      col = mix(col, inner, gl);
      col = mix(col, trimCol * 0.8, reveal);
      glass = gl * isGlass;
      smooth_ = max(smooth_ * (1.0 - open), gl);
      emissive += em * gl;
      sunOcc = mix(sunOcc, secSunThrough(pg, lo, hi, recess, fw), gl * detail);
      sunOcc = mix(sunOcc, 0.5, reveal);
      ao *= 1.0 - 0.35 * reveal;
    }

    if (shutters && !door && !shop && bw > ww + 1.3) {
      float edge = 0.5 * ww + fr;
      float leafW = min(0.5 * ww, 0.5 * bw - edge - 0.04);
      float sx = abs(cx) - edge;
      float leaf = secSpanP(sx, 0.0, leafW, fw.x, bw) * secSpanP(cy, lo.y, hi.y, fw.y, fh);
      float slat = fract(cy * 14.0);
      float resolved = 1.0 - smoothstep(0.022, 0.071, fw.y);
      vec3 leafCol = accent * mix(0.88, 0.6 + 0.42 * smoothstep(0.0, 0.5, slat), resolved);
      float body = secSpan(sx, 0.05, leafW - 0.05, fw.x) *
        secSpan(cy, lo.y + 0.06, hi.y - 0.06, fw.y) *
        (1.0 - secSpan(cy, sill + 0.5 * wh - 0.03, sill + 0.5 * wh + 0.03, fw.y));
      leafCol = mix(accent * 0.86, leafCol, mix(1.0, body, detail));
      if (sunny) {
        vec2 ps = p + secShade(0.05);
        float sh = secSpan(abs(ps.x) - edge, 0.0, leafW, fw.x) * secSpan(ps.y, lo.y, hi.y, fw.y);
        sunOcc *= 1.0 - 0.8 * sh * (1.0 - leaf) * (1.0 - open) * detail;
      }
      col = mix(col, leafCol, leaf);
      tilt.y += (slat - 0.5) * 0.7 * body * leaf * resolved;
      smooth_ = max(smooth_, leaf * 0.5);
    }
    if (balcony && !geo) {
      float reach = min(0.5 * ww + 0.42, 0.5 * bw - 0.04);
      float sx = secSpanP(cx, -reach, reach, fw.x, bw);
      float bars = mix(step(fract(cx * 9.0), 0.18), 0.18, 1.0 - detail);
      float rail = max(bars * secSpan(cy, 0.12, 1.02, fw.y), secSpan(cy, 0.98, 1.04, fw.y));
      col = mix(col, vec3(0.012), sx * rail * 0.92);
      glass *= 1.0 - sx * rail;
      float slab = sx * secSpanP(cy, 0.0, 0.12, fw.y, fh);
      col = mix(col, SEC_BASALT * 1.5, slab);
      if (sunny) {
        vec2 ps = p + secShade(0.45);
        float sh = secSpan(ps.x, -reach, reach, fw.x) * secSpan(ps.y, 0.0, 0.12, fw.y);
        sunOcc *= 1.0 - 0.85 * sh * (1.0 - slab);
      }
    }
    if (balMode != 0 && fi > 0.5 && (balMode == 1 || mod(bi, 2.0) < 0.5)) {
      float reach = 0.5 * ww + 0.42;
      float shade = secSpan(cx, -reach, reach, fw.x) * smoothstep(0.4, 0.0, fh - cy);
      ao *= 1.0 - 0.4 * shade * detail;
    }
  } else if ((facade == 1 || facade == 2) && inFloors && bays >= 1.0) {
    float bw = (len - 2.0 * margin) / bays;
    float bi = clamp(floor((along - margin) / bw), 0.0, bays - 1.0);
    float cx = along - margin - (bi + 0.5) * bw;
    vec2 p = vec2(cx, cy);
    vec2 period = vec2(bw, fh);
    vec2 wid = vec2(bi + edgeId * 3.1, fi + seed * 0.77);
    float wr = secHash12(wid);
    float wr2 = secHash12(wid + 41.3);
    float wr3 = secHash12(wid + 87.1);
    float lit = step(wr, uLit * (0.35 + 1.3 * r4 * r4));
    vec3 warm = mix(vec3(1.0, 0.6, 0.26), vec3(1.0, 0.82, 0.55), wr2);
    bool loggia = facade == 2 || balMode != 0 || secHash12(vec2(bi + edgeId, 5.0)) < 0.3;
    vec2 roomLo = vec2(-0.5 * bw, 0.0);
    vec2 roomHi = vec2(0.5 * bw, fh - 0.3);
    vec3 metal = r3 < 0.5 ? vec3(0.06) : vec3(0.55, 0.56, 0.57);
    if (groundFloor && doorOk) {
      vec2 lo = vec2(-0.5 * bw + 0.3, 0.12);
      vec2 hi = vec2(0.5 * bw - 0.3, min(2.8, fh - 0.45));
      float depth = 0.2 * detail;
      float open = secRectP(p, lo, hi, fw, period);
      vec2 pg = p + secInto(depth);
      float inG = secRect(pg, lo, hi, fw);
      float gl = open * inG;
      float rim = 1.0 - secRect(pg, lo + 0.05, hi - 0.05, fw);
      float bars = secSpan(abs(fract(pg.x / 1.3 + 0.5) - 0.5) * 1.3, 0.0, 0.03, fw.x);
      float sash = max(rim, bars) * detail;
      vec3 room = secRoom(pg, roomLo, roomHi, 6.0, wr * 91.0, fw);
      // Recessed shopfront roller shades sit behind the transom, above eye height.
      float transom = secSpan(pg.y, hi.y - 0.55, hi.y - 0.50, fw.y) * detail;
      sash = max(sash, transom);
      float shade = smoothstep(hi.y - 0.35 - 0.4 * wr, hi.y - 0.30 - 0.4 * wr, pg.y);
      shade *= detail;
      vec3 fabric = vec3(0.23, 0.21, 0.16);
      vec3 backing = mix(room * 0.22, fabric, shade);
      col = mix(col, mix(backing, metal, sash), gl);
      col = mix(col, wall * 0.6, open * (1.0 - inG));
      glass = gl * (1.0 - sash);
      smooth_ = gl;
      vec3 glow = mix(room, fabric * 0.45, shade);
      emissive += glow * vec3(1.0, 0.9, 0.75) * step(wr, uLit * 2.0) * gl * (1.0 - sash) * 0.4;
      sunOcc = mix(sunOcc, secSunThrough(pg, lo, hi, depth, fw), gl * detail);
    } else if (loggia) {
      vec2 lo = vec2(-0.5 * bw + 0.14, 0.02);
      vec2 hi = vec2(0.5 * bw - 0.14, fh - 0.42);
      float depth = (geo ? 0.14 : 0.85) * detail;
      float open = secRectP(p, lo, hi, fw, period);
      vec2 pg = p + secInto(depth);
      float inG = secRect(pg, lo, hi, fw);
      float gl = open * inG;
      float reveal = open * (1.0 - inG);
      vec2 q = clamp((pg - lo) / (hi - lo), 0.0, 1.0);
      float rim = 1.0 - secRect(pg, lo + 0.05, hi - 0.05, fw);
      float mull = secSpan(abs(pg.x - 0.12 * bw * (wr2 - 0.5)), 0.0, 0.03, fw.x);
      float sash = max(rim, mull) * detail;
      vec2 pc = pg + secInto(0.1 * detail);
      float qx = (pc.x - lo.x) / (hi.x - lo.x);
      float clothX = wr2 < 0.5 ? qx : 1.0 - qx;
      float hem = 0.12 + 0.47 * wr3 + 0.045 * q.y * q.y;
      float edge = max(fw.x / (hi.x - lo.x), 0.005);
      float curtain = (1.0 - smoothstep(hem - edge, hem + edge, clothX)) * detail;
      float folds = 0.79 + 0.21 * sin(pc.x * 21.0 + wr * 20.0)
        * (1.0 - smoothstep(0.04, 0.13, fw.x));
      vec3 cloth = mix(vec3(0.76, 0.68, 0.51), vec3(0.83, 0.85, 0.80), wr2) * folds;
      vec3 room = secRoom(pg, roomLo, roomHi, 4.0, wr * 77.0, fw);
      vec3 inner = mix(mix(room * 0.12, cloth * 0.5, curtain), metal, sash);
      vec3 glow = warm * lit * mix(room * 1.1, cloth * 0.7, curtain) * (1.0 - sash);
      col = mix(col, inner, gl);
      col = mix(col, wall * 0.62, reveal);
      glass = gl * (1.0 - sash);
      smooth_ = gl;
      sunOcc = mix(sunOcc, secSunThrough(pg, lo, hi, depth, fw), gl * detail);
      sunOcc = mix(sunOcc, 0.45, reveal);
      if (!geo) {
        float guard = secSpan(cy, 0.0, 1.05, fw.y) * open;
        // Keep the room and reveal visible through the balcony panel. The exposed edge
        // catches more green than the face of laminated glass.
        float joint = secSpan(abs(cx), 0.0, 0.022, fw.x) * detail;
        vec3 guardCol = facade == 2
          ? col * vec3(0.72, 0.87, 0.85) + vec3(0.027, 0.054, 0.055)
            + joint * vec3(0.04, 0.09, 0.075)
          : wall * 0.85;
        col = mix(col, guardCol, guard);
        col = mix(col, vec3(0.5), secSpan(cy, 1.0, 1.06, fw.y) * open * detail);
        glow *= 1.0 - guard * 0.5;
        glass = max(glass * (1.0 - guard), facade == 2 ? guard * 0.8 : 0.0);
        smooth_ = max(smooth_ * (1.0 - guard), glass);
        sunOcc = mix(sunOcc, 1.0, guard);
      }
      emissive += glow * gl;
      vec2 pane = floor(vec2(step(0.0, pg.x), 0.0)) + wid;
      tilt += (secHash22(pane) - 0.5) * 0.03 * detail;
    } else {
      vec2 lo = vec2(-0.5 * bw + 0.1, 0.95);
      vec2 hi = vec2(0.5 * bw - 0.1, fh - 0.7);
      float depth = 0.12 * detail;
      float open = secRectP(p, lo, hi, fw, period);
      vec2 pg = p + secInto(depth);
      float inG = secRect(pg, lo, hi, fw);
      float gl = open * inG;
      vec2 q = clamp((pg - lo) / (hi - lo), 0.0, 1.0);
      float sash = max(
        secSpan(abs(pg.x), 0.0, 0.03, fw.x),
        1.0 - secRect(pg, lo + 0.05, hi - 0.05, fw)
      ) * detail;
      float blind = step(wr2, 0.6) * step(1.0 - 0.85 * wr3, q.y);
      float slats = 0.85 + 0.15 * step(0.5, fract(pg.y * 18.0));
      vec3 room = secRoom(pg, roomLo, roomHi, 4.0, wr * 77.0, fw);
      vec3 inner = mix(room * 0.12, vec3(0.74, 0.73, 0.7) * mix(1.0, slats, detail), blind);
      inner = mix(inner, metal, sash);
      col = mix(col, inner, gl);
      col = mix(col, wall * 0.62, open * (1.0 - inG));
      glass = gl * (1.0 - sash) * (1.0 - blind);
      smooth_ = gl;
      emissive += warm * lit * room * 1.1 * gl * (1.0 - sash) * (1.0 - blind * 0.8);
      sunOcc = mix(sunOcc, secSunThrough(pg, lo, hi, depth, fw), gl * detail);
      vec2 pane = floor(vec2(step(0.0, pg.x), 0.0)) + wid;
      tilt += (secHash22(pane) - 0.5) * 0.03 * detail;
    }
    if (balMode != 0 && !groundFloor) ao *= 1.0 - 0.3 * smoothstep(0.7, 0.0, fh - cy);
    float fin = secSpan(abs(cx), 0.5 * bw - 0.07, 0.5 * bw, fw.x) * step(0.5, float(balMode));
    col = mix(col, col * 0.86, fin * detail);
  } else if (facade == 4) {
    float height = levels * fh;
    if (tower) {
      float radius = min(0.6, len * 0.17);
      vec2 p = vec2(along - 0.5 * len, y - (eaveY - 1.2 - 2.2 * radius));
      float sd = secSlot(p, 2.2 * radius, radius);
      col = mix(col, stone, clamp(0.5 - (sd - 0.16) / px, 0.0, 1.0));
      vec2 pg = p + secInto(0.35 * detail);
      float hole = clamp(0.5 - secSlot(pg, 2.2 * radius, radius) / px, 0.0, 1.0);
      float cut = clamp(0.5 - sd / px, 0.0, 1.0);
      col = mix(col, stone * 0.6, cut);
      col = mix(col, vec3(0.008), cut * hole);
      col = mix(col, stone, secSpan(below, 0.0, 0.3, fw.y));
      float course2 = secSpan(below, 0.3 * height, 0.3 * height + 0.22, fw.y);
      col = mix(col, stone, course2 * step(8.0, height));
    } else if (front && below > 0.0) {
      float halfW = clamp(len * 0.14, 0.9, 1.7);
      float doorH = clamp(height * 0.36, 2.6, 5.2);
      vec2 p = vec2(along - 0.5 * len, y - floorY);
      vec2 dp = vec2(p.x, p.y - 0.5 * doorH);
      float sd = secSlot(vec2(dp.x, max(dp.y, -0.5 * doorH + halfW) ), 0.5 * doorH, halfW);
      sd = max(sd, -p.y);
      float far = smoothstep(0.5, 1.5, px);
      col = mix(col, stone, mix(clamp(0.5 - (sd - 0.5) / px, 0.0, 1.0), 0.0, far));
      float ring = fract(max(sd, 0.0) / 0.17);
      col *= 1.0 - 0.25 * step(sd, 0.5) * step(0.0, sd) * step(0.8, ring) * detail;
      vec2 pg = dp + secInto(0.45 * detail);
      float sdg = secSlot(vec2(pg.x, max(pg.y, -0.5 * doorH + halfW)), 0.5 * doorH, halfW);
      float cut = clamp(0.5 - sd / px, 0.0, 1.0) * (1.0 - far);
      float leafs = clamp(0.5 - sdg / px, 0.0, 1.0);
      vec3 wood = vec3(0.16, 0.085, 0.045) * (0.8 + 0.3 * step(0.5, fract(pg.x * 5.0)));
      wood = mix(wood, vec3(0.03), secSpan(pg.x, -0.02, 0.02, fw.x));
      col = mix(col, mix(stone * 0.55, wood, leafs), cut);
      sunOcc = mix(sunOcc, 0.3, cut);
      float rr = clamp(len * 0.085, 0.6, 1.25);
      vec2 rc = vec2(p.x, p.y - min(height * 0.74, doorH + 1.2 + rr * 1.6));
      float rd = length(rc) - rr;
      col = mix(col, stone, mix(clamp(0.5 - (rd - 0.28) / px, 0.0, 1.0), 0.0, far));
      float spokes = step(0.82, abs(sin(atan(rc.y, rc.x) * 6.0))) + step(abs(rd + 0.5 * rr), 0.04);
      float rose = clamp(0.5 - rd / px, 0.0, 1.0) * (1.0 - far);
      vec3 pane = mix(vec3(0.02, 0.03, 0.07), vec3(0.09, 0.03, 0.02), secHash12(floor(rc * 6.0)));
      col = mix(col, mix(pane, stone * 0.8, clamp(spokes, 0.0, 1.0) * detail), rose);
      glass = rose * 0.5;
      smooth_ = rose;
      emissive += vec3(1.0, 0.7, 0.35) * rose * uLit * 0.4;
    } else if (below > 0.0 && bays >= 1.0 && height > 5.0) {
      float bw = (len - 2.0 * margin) / bays;
      float bi = clamp(floor((along - margin) / bw), 0.0, bays - 1.0);
      float cx = along - margin - (bi + 0.5) * bw;
      float halfH = clamp(height * 0.19, 0.9, 2.8);
      vec2 p = vec2(cx, y - (floorY + height * 0.56));
      float sd = secSlot(p, halfH, 0.5);
      float far = smoothstep(0.5, 1.5, px);
      col = mix(col, stone, mix(clamp(0.5 - (sd - 0.16) / px, 0.0, 1.0), 0.05, far));
      vec2 pg = p + secInto(0.3 * detail);
      float cut = mix(clamp(0.5 - sd / px, 0.0, 1.0), 0.03, far);
      float open = cut * clamp(0.5 - secSlot(pg, halfH, 0.5) / px, 0.0, 1.0);
      float pick = secHash12(floor(pg * 5.0));
      vec3 stained = mix(vec3(0.02, 0.03, 0.07), vec3(0.09, 0.03, 0.02), pick);
      col = mix(col, stone * 0.6, cut);
      col = mix(col, stained, open);
      glass = open * 0.6;
      smooth_ = open;
      emissive += vec3(1.0, 0.7, 0.35) * open * uLit * 0.5;
      if (height > 11.0) {
        vec2 pl = vec2(cx, y - (floorY + 2.9));
        vec2 lo = vec2(-0.42, -0.7);
        vec2 hi = vec2(0.42, 0.7);
        float near = 1.0 - far;
        col = mix(col, stone, secRect(pl, lo - 0.15, hi + 0.15, fw) * near);
        float hole = secRect(pl, lo, hi, fw) * near;
        vec2 pd = pl + secInto(0.35 * detail);
        float deep = hole * secRect(pd, lo, hi, fw);
        float grille = max(
          secSpan(abs(fract(pl.x / 0.21) - 0.5) * 0.21, 0.0, 0.012, fw.x),
          secSpan(abs(fract(pl.y / 0.35) - 0.5) * 0.35, 0.0, 0.012, fw.y)
        ) * detail;
        col = mix(col, stone * 0.6, hole);
        col = mix(col, vec3(0.012, 0.015, 0.02), deep);
        col = mix(col, vec3(0.02), hole * grille);
        sunOcc = mix(sunOcc, 0.3, hole);
        float band = secSpan(y - floorY - 0.4 * height, 0.0, 0.2, fw.y) * (1.0 - cut);
        col = mix(col, stone, band * near);
      }
    }
  }

  secAlbedo = col;
  secRough = mix(secRough, 0.5, max(smooth_ - glass, 0.0));
  secRough = mix(secRough, 0.05, glass);
  secMapN = normalize(mix(secMapN, vec3(0.0, 0.0, 1.0), smooth_) + vec3(tilt, 0.0));
  float farLit = smoothstep(0.35, 1.2, px);
  secEmissive = emissive * mix(1.7, 2.4, farLit);
  secGlass = glass;
  secSunOcc = sunOcc;
  secAo = ao;
}
`;
