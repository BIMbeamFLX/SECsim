/** Types of the meshoptimizer simplifier shipped with three (no declarations upstream). */
declare module 'three/examples/jsm/libs/meshopt_simplifier.module.js' {
  export type SimplifyFlag = 'LockBorder' | 'Sparse' | 'ErrorAbsolute' | 'Prune' | 'Permissive';
  export const MeshoptSimplifier: {
    supported: boolean;
    ready: Promise<void>;
    /** Returns the new index buffer and the error reached, relative to the mesh extent. */
    simplify(
      indices: Uint32Array,
      vertexPositions: Float32Array,
      vertexPositionsStride: number,
      targetIndexCount: number,
      targetError: number,
      flags?: SimplifyFlag[],
    ): [Uint32Array, number];
    /** As simplify; vertices with a 1 in vertexLock never move. */
    simplifyWithAttributes(
      indices: Uint32Array,
      vertexPositions: Float32Array,
      vertexPositionsStride: number,
      vertexAttributes: Float32Array,
      vertexAttributesStride: number,
      attributeWeights: number[],
      vertexLock: Uint8Array | null,
      targetIndexCount: number,
      targetError: number,
      flags?: SimplifyFlag[],
    ): [Uint32Array, number];
    getScale(vertexPositions: Float32Array, vertexPositionsStride: number): number;
  };
}
