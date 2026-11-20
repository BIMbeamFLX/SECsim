/** Cut a single baked mesh into movable parts by connectivity and by position. */

/** Component number per triangle; components are numbered by falling triangle count. */
export interface Components {
  /** One entry per triangle. */
  ofTriangle: Uint32Array;
  /** Triangle count per component. */
  sizes: number[];
}

/** Connected components of an indexed mesh; vertices at the same position count as one. */
export function connectedComponents(
  positions: ArrayLike<number>,
  index: ArrayLike<number>,
  weldM = 1e-5,
): Components {
  const vertexCount = Math.floor(positions.length / 3);
  const welded = new Uint32Array(vertexCount);
  const byPosition = new Map<string, number>();
  for (let i = 0; i < vertexCount; i += 1) {
    const key = [0, 1, 2].map((k) => Math.round(positions[i * 3 + k] / weldM)).join(',');
    let id = byPosition.get(key);
    if (id === undefined) {
      id = byPosition.size;
      byPosition.set(key, id);
    }
    welded[i] = id;
  }
  const parent = new Uint32Array(byPosition.size);
  for (let i = 0; i < parent.length; i += 1) parent[i] = i;
  const find = (start: number): number => {
    let node = start;
    while (parent[node] !== node) {
      parent[node] = parent[parent[node]];
      node = parent[node];
    }
    return node;
  };
  const triangleCount = Math.floor(index.length / 3);
  for (let t = 0; t < triangleCount; t += 1) {
    const a = find(welded[index[t * 3]]);
    parent[find(welded[index[t * 3 + 1]])] = a;
    parent[find(welded[index[t * 3 + 2]])] = a;
  }
  const counts = new Map<number, number>();
  for (let t = 0; t < triangleCount; t += 1) {
    const root = find(welded[index[t * 3]]);
    counts.set(root, (counts.get(root) ?? 0) + 1);
  }
  const order = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const rank = new Map(order.map(([root], i) => [root, i]));
  const ofTriangle = new Uint32Array(triangleCount);
  for (let t = 0; t < triangleCount; t += 1) {
    ofTriangle[t] = rank.get(find(welded[index[t * 3]])) ?? 0;
  }
  return { ofTriangle, sizes: order.map(([, count]) => count) };
}

/** Sort the triangles of an indexed mesh into named parts; returns one index list per part. */
export function partitionTriangles<Part extends string>(
  positions: ArrayLike<number>,
  index: ArrayLike<number>,
  parts: readonly Part[],
  classify: (
    triangle: number,
    corners: readonly [number, number, number][],
    centroid: readonly [number, number, number],
  ) => Part,
): Record<Part, number[]> {
  const out = Object.fromEntries(parts.map((part) => [part, [] as number[]])) as Record<
    Part,
    number[]
  >;
  const triangleCount = Math.floor(index.length / 3);
  for (let t = 0; t < triangleCount; t += 1) {
    const ids = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
    const corners = ids.map(
      (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]] as [
        number,
        number,
        number,
      ],
    );
    const centroid: [number, number, number] = [0, 1, 2].map(
      (k) => (corners[0][k] + corners[1][k] + corners[2][k]) / 3,
    ) as [number, number, number];
    out[classify(t, corners, centroid)].push(ids[0], ids[1], ids[2]);
  }
  return out;
}
