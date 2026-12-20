import { HemisphericLight, NullEngine, PointLight, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";
import { describe, expect, it } from "vitest";
import { CAVE_WALLS } from "../../shared/game-data/world-layout";
import { createCave } from "./cave";

describe("cave cutaway", () => {
  it("keeps the visual walls aligned with navigation and opens the roof around the player", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const cave = createCave(scene, []);
      for (const [index, [a, b]] of CAVE_WALLS.entries()) {
        const wall = scene.getMeshByName(`cave-wall-${index}`)!;
        const bounds = wall.getBoundingInfo().boundingBox;
        expect(bounds.minimumWorld.x).toBeGreaterThanOrEqual(Math.min(a.x, b.x) - 0.49);
        expect(bounds.maximumWorld.x).toBeLessThanOrEqual(Math.max(a.x, b.x) + 0.49);
        expect(bounds.minimumWorld.z).toBeGreaterThanOrEqual(Math.min(a.z, b.z) - 0.49);
        expect(bounds.maximumWorld.z).toBeLessThanOrEqual(Math.max(a.z, b.z) + 0.49);
      }
      const roofs = [0, 1, 2].map((index) => scene.getMeshByName(`cave-roof-${index}`)!);
      cave.update({ x: -100, z: -39 }, { x: -96, z: -49 }, null);
      expect(roofs.every((roof) => roof.isEnabled())).toBe(true);
      cave.update({ x: -114, z: -30 }, { x: -114, z: -42 }, { x: -118, z: -19 });
      expect(roofs.every((roof) => !roof.isEnabled())).toBe(true);
      expect(scene.getMeshByName("cave-wall-6")!.visibility).toBeLessThan(1);
      cave.update({ x: -114, z: -30 }, { x: -114, z: -42 }, null);
      const visibility = CAVE_WALLS.map((_, index) => scene.getMeshByName(`cave-wall-${index}`)!.visibility);
      cave.update({ x: -114, z: -30 }, { x: -114, z: -42 }, { x: -126, z: -39 });
      expect(CAVE_WALLS.map((_, index) => scene.getMeshByName(`cave-wall-${index}`)!.visibility)).toEqual(visibility);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it("uses cave lighting on the floor while allowing the equipped lantern to illuminate it", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const daylight = new HemisphericLight("daylight", Vector3.Up(), scene);
      const lantern = new PointLight("lantern", Vector3.Zero(), scene);
      createCave(scene, [daylight]);
      for (let index = 0; index < 3; index += 1) {
        const floor = scene.getMeshByName(`cave-floor-${index}`)!;
        const ambient = scene.getLightByName(`cave-floor-light-${index}`)!;
        expect(floor.material).toBeInstanceOf(StandardMaterial);
        if (!(floor.material instanceof StandardMaterial)) throw new Error("Missing cave floor material");
        expect(floor.material.disableLighting).toBe(false);
        expect(daylight.canAffectMesh(floor)).toBe(false);
        expect(ambient.canAffectMesh(floor)).toBe(true);
        expect(lantern.canAffectMesh(floor)).toBe(true);
        const outside = scene.getMeshByName("cave-entry-arch")!;
        expect(ambient.canAffectMesh(outside)).toBe(false);
      }
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
