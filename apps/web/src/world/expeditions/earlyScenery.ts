import type { Kit } from './kit';

const rock = [0x514d48, 0x605953, 0x504d4b, 0x716a5d];
const leaf = [0x3f5b40, 0x55744a, 0x678452];
const tile = [0x9b4936, 0xb76044, 0xa8563a];
const plaster = [0xe6d6b7, 0xd8bb94, 0xe0c5aa];

function noise(seed: number) {
  const v = Math.sin(seed * 12.9898 + 7.225) * 43758.5453;
  return v - Math.floor(v);
}

/** Cobbles interrupt the dusty trail and lichen grows in the channel wall joints. */
export function levadaTrail(k: Kit) {
  for (let i = 0; i < 290; i++) {
    const x = noise(i) * 4 - 2,
      z = noise(i + 400) * 24 - 12;
    k.ellipsoid(
      x,
      -0.026,
      z,
      0.1 + noise(i + 29) * 0.14,
      0.041,
      0.07 + noise(i + 17) * 0.12,
      rock[i % 4],
    ).rotation.y = noise(i + 13) * 3;
  }
  for (let i = 0; i < 48; i++) {
    const z = i * 0.5 - 11.75;
    k.box(-2.045, 0.2 + noise(i) * 0.045, z, 0.055, 0.33, 0.44, rock[i % 4]);
    if (i % 4 === 0) k.ellipsoid(-2.08, 0.49, z, 0.11, 0.05, 0.18, 0x747b4a);
  }
  for (let i = 0; i < 14; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    const x = s * (4.8 + noise(i + 13) * 2.7),
      z = -12 + i * 1.7;
    const base = s > 0 ? 0 : 1;
    const h = 3 + noise(i) * 2,
      bark = i % 2 ? 0x635b4c : 0x514c40;
    k.beam([x, base, z], [x + 0.25, base + h, z - 0.2], 0.17, bark);
    for (let b = 0; b < 3; b++) {
      const a = i + b * 2.09,
        dx = Math.cos(a) * 1.3,
        dz = Math.sin(a) * 1.4;
      k.beam([x + 0.15, base + h * 0.54, z], [x + dx, base + h + 0.3, z + dz], 0.08, bark);
      k.ellipsoid(
        x + dx,
        base + h + 0.55,
        z + dz,
        1.65 + noise(i + b) * 0.5,
        1.17,
        1.68,
        leaf[(i + b) % 3],
      );
    }
  }
  for (let i = 0; i < 30; i++) {
    const x = 2.6 + noise(i + 4) * 1.45,
      z = noise(i + 28) * 24 - 12;
    for (let j = 0; j < 5; j++) {
      const a = j * 1.25 + noise(i),
        dx = Math.cos(a) * 0.29,
        dz = Math.sin(a) * 0.29;
      k.beam([x, 0.035, z], [x + dx, 0.28, z + dz], 0.021, leaf[i % 3]);
      const frond = k.ellipsoid(
        x + dx * 0.73,
        0.21,
        z + dz * 0.73,
        0.23,
        0.037,
        0.085,
        leaf[(i + j) % 3],
      );
      frond.rotation.y = -a;
    }
  }
}

/** Copper bell, cross and twin basalt-trimmed towers over the Monte sled stand. */
export function monteChurch(k: Kit) {
  const z = -21,
    ivory = 0xe4dfc9,
    basalt = 0x555359;
  k.box(0, 3.3, z, 10.2, 6.6, 14, ivory);
  k.box(0, 0.36, z, 10.5, 0.72, 14.25, basalt);
  for (const s of [-1, 1]) {
    k.box(s * 2.55, 7.2, z, 5.6, 0.26, 14.6, tile[1]).rotation.z = -s * 0.27;
    const x = s * 4.35;
    k.box(x, 5.3, z + 6.4, 2.5, 10.6, 2.7, ivory);
    for (const h of [1.1, 6.6, 8.9, 10.5]) k.box(x, h, z + 6.4, 2.7, 0.21, 2.9, basalt);
    k.box(x, 8.15, z + 7.77, 0.92, 1.56, 0.08, 0x363634);
    k.ellipsoid(x, 8.92, z + 7.77, 0.46, 0.46, 0.055, 0x363634);
    k.ellipsoid(x, 8.29, z + 7.83, 0.25, 0.28, 0.09, 0x927648);
    k.ellipsoid(x, 10.88, z + 6.4, 1.2, 0.69, 1.3, basalt);
    k.pole(x, 11.85, z + 6.4, 0.045, 0.87, basalt);
    k.box(x, 12.02, z + 6.4, 0.55, 0.076, 0.08, basalt);
  }
  k.box(0, 1.65, z + 7.11, 2.2, 3.3, 0.12, 0x565046);
  k.ellipsoid(0, 3.28, z + 7.11, 1.1, 1.08, 0.08, 0x565046);
  for (let j = 0; j < 6; j++)
    k.box(0, 0.04 * j, z + 7.55 + 0.41 * (5 - j), 6.3, 0.09, 0.5, rock[j % 4]);
}

/** Bay of Câmara de Lobos, with homes climbing behind the moorings. */
export function fishingVillage(k: Kit, dressQuay = true) {
  k.ridge(
    [235, 199, 178, 160, 170, 184, 205, 202, 189, 201, 216],
    230,
    49,
    -29,
    0.24,
    100,
    0x677764,
  );
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 12; col++) {
      const n = row * 12 + col,
        x = col * 6 - 35 + noise(n) * 2,
        z = -27 - row * 9 - noise(n + 8) * 4;
      const y = 1 + row * 3,
        w = 2.6 + noise(n) * 0.75;
      k.box(x, y, z, w * 1.9, 2.6, 3.7, plaster[n % 3]);
      for (const s of [-1, 1])
        k.box(x + s * w * 0.48, y + 1.6, z, w * 1.03, 0.19, 3.95, tile[n % 3]).rotation.z =
          -s * 0.24;
      k.box(x - 0.85, y, z + 1.88, 0.65, 0.93, 0.07, 0x4d6466);
      k.box(x + 0.85, y, z + 1.88, 0.65, 0.93, 0.07, 0x4d6466);
    }
  }
  if (!dressQuay) return;
  for (let i = 0; i < 8; i++) {
    const z = i * 2.34 - 9.4;
    for (let j = 0; j < 5; j++) {
      const a = j * 1.25;
      k.ellipsoid(
        -2.38 + 0.1 * Math.cos(a),
        0.1 + (i % 2) * 0.08,
        z + 0.18 * Math.sin(a),
        0.13,
        0.1,
        0.13,
        i % 2 ? 0xa65c3a : 0xd2aa67,
      );
    }
    if (i % 2) continue;
    k.box(2.67, 0.23, z, 0.56, 0.46, 0.82, 0x815c3e);
    for (let j = 0; j < 3; j++) k.box(2.38, 0.1 + j * 0.15, z, 0.04, 0.047, 0.83, 0xb18c5b);
  }
}
