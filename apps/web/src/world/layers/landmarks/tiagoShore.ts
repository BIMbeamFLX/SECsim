import { Color, DodecahedronGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash01 } from './geometry';

/** Interlocking basalt at the wave line below São Tiago's concrete promenade. */
export function buildTiagoShore() {
  const rim = [[1512, 1170], [1538, 1176], [1559, 1168], [1575.6, 1163.5]];
  const prototype = new DodecahedronGeometry(1);
  const rocks = [];
  const color = new Color();
  let seed = 0;
  for (let i = 1; i < rim.length; i++) {
    const [x, z] = rim[i - 1];
    const dx = rim[i][0] - x, dz = rim[i][1] - z;
    const length = Math.hypot(dx, dz);
    for (let distance = 0; distance < length; distance += 1.6 + hash01(seed, 1)) {
      seed++;
      const spread = Math.min(1, (i === 1 ? distance + 1 : 9) / 5,
        (i === rim.length - 1 ? length - distance + 1 : 9) / 5);
      for (let row = 0; row < 2; row++) {
        const offset = spread * (row * 2.2 + 0.7 + hash01(seed, row));
        const rock = prototype.clone();
        rock.applyMatrix4(new Matrix4().makeRotationY(6 * hash01(seed, row, 2)));
        rock.scale((1.9 + hash01(seed, row, 3)) * spread + 0.4,
          1.1 + hash01(seed, row, 4) * 0.5, 1.9 + hash01(seed, row, 5));
        rock.translate(x + (dx * distance - dz * offset) / length,
          0.50 - row * 0.85, z + (dz * distance + dx * offset) / length);
        color.setHex(row ? 0x373843 : 0x555154).multiplyScalar(0.72 + hash01(seed, row, 6) * 0.48);
        const colors = new Float32Array(rock.getAttribute('position').count * 3);
        for (let j = 0; j < colors.length; j += 3) color.toArray(colors, j);
        rock.setAttribute('color', new Float32BufferAttribute(colors, 3));
        rocks.push(rock);
      }
    }
  }
  const mesh = new Mesh(mergeGeometries(rocks), new MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, flatShading: true,
  }));
  mesh.name = 'SOLID_TiagoShore';
  mesh.receiveShadow = true;
  return mesh;
}
