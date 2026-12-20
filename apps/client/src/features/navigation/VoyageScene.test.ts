import { Mesh, NullEngine, Scene, VertexData } from "@babylonjs/core";
import { describe, expect, it } from "vitest";
import { mergeShipMeshes } from "./VoyageScene";

describe("voyage ship model", () => {
  it("preserves triangles when merging the unindexed cargo model", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const parts = [0, 1].map((offset) => {
        const mesh = new Mesh(`part-${offset}`, scene);
        const data = new VertexData();
        data.positions = [offset, 0, 0, offset + 1, 0, 0, offset, 1, 0];
        data.applyToMesh(mesh);
        mesh.isUnIndexed = true;
        return mesh;
      });
      const ship = mergeShipMeshes(parts);
      expect(ship.getTotalVertices()).toBe(6);
      expect(ship.getTotalIndices()).toBe(6);
      expect(ship.isUnIndexed).toBe(false);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
