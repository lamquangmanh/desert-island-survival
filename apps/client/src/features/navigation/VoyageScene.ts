import {
  ArcRotateCamera,
  Color3,
  Color4,
  Engine,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Scene,
  SceneLoader,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { modelUrl } from "../../shared/api/base-path";
import {
  VOYAGE_DESTINATION,
  VOYAGE_HARBOR,
  VOYAGE_HEIGHT,
  VOYAGE_PIRATE,
  VOYAGE_WIDTH,
  voyageHazard,
} from "../../shared/game-data/voyage";

type Point = { x: number; y: number };
export interface VoyageSceneController {
  setPosition: (point: Point) => void;
  setHeading: (heading: number) => void;
  dispose: () => void;
}

const TILE = 4;
const worldX = (x: number) => (x - (VOYAGE_WIDTH - 1) / 2) * TILE;
const worldZ = (y: number) => ((VOYAGE_HEIGHT - 1) / 2 - y) * TILE;

export function mergeShipMeshes(parts: Mesh[]): Mesh {
  if (parts.length === 0) throw new Error("Cargo ship model has no meshes.");
  // The source GLB uses unindexed triangles; Babylon's mesh merge needs indices.
  for (const part of parts) {
    if (part.getTotalIndices() === 0) {
      if (part.getTotalVertices() % 3 !== 0) throw new Error("Cargo ship has invalid triangles.");
      part.setIndices(Array.from({ length: part.getTotalVertices() }, (_, index) => index));
      part.isUnIndexed = false;
    }
  }
  const ship = Mesh.MergeMeshes(parts, true, true, undefined, false, false);
  if (!ship) throw new Error("Cargo ship model could not be prepared.");
  return ship;
}

export async function createVoyageScene(
  canvas: HTMLCanvasElement,
  initial: Point,
  onContextLost: () => void,
  signal: AbortSignal,
): Promise<VoyageSceneController> {
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  try {
    scene.clearColor = new Color4(0.52, 0.75, 0.83, 1);
    const camera = new ArcRotateCamera("voyage-camera", -Math.PI / 2, 0.72, 37, Vector3.Zero(), scene);
    camera.minZ = 0.1;
    new HemisphericLight("voyage-light", new Vector3(0, 1, 0), scene).intensity = 1.15;

    const material = (name: string, color: string) => {
      const result = new StandardMaterial(name, scene);
      result.diffuseColor = Color3.FromHexString(color);
      result.specularColor = new Color3(0.05, 0.05, 0.05);
      return result;
    };
    const water = material("sea", "#357e91");
    const sand = material("sand", "#d9c897");
    const stone = material("reef", "#777e7a");
    const dark = material("pirate-hull", "#352e2a");
    const sail = material("pirate-sail", "#272f31");
    const marker = material("destination-marker", "#dcb253");

    const sea = MeshBuilder.CreateGround("sea", {
      width: VOYAGE_WIDTH * TILE, height: VOYAGE_HEIGHT * TILE,
    }, scene);
    sea.material = water;
    const lines: Vector3[][] = [];
    for (let x = 0; x <= VOYAGE_WIDTH; x += 1) {
      const at = (x - VOYAGE_WIDTH / 2) * TILE;
      lines.push([new Vector3(at, 0.025, -VOYAGE_HEIGHT * TILE / 2), new Vector3(at, 0.025, VOYAGE_HEIGHT * TILE / 2)]);
    }
    for (let y = 0; y <= VOYAGE_HEIGHT; y += 1) {
      const at = (y - VOYAGE_HEIGHT / 2) * TILE;
      lines.push([new Vector3(-VOYAGE_WIDTH * TILE / 2, 0.025, at), new Vector3(VOYAGE_WIDTH * TILE / 2, 0.025, at)]);
    }
    const grid = MeshBuilder.CreateLineSystem("sea-grid", { lines }, scene);
    grid.color = Color3.FromHexString("#73afba");
    grid.alpha = 0.55;

    for (const [name, point] of [["harbor", VOYAGE_HARBOR], ["destination", VOYAGE_DESTINATION]] as const) {
      const island = MeshBuilder.CreateCylinder(name, { diameter: 2.8, height: 0.4, tessellation: 8 }, scene);
      island.position.set(worldX(point.x) - 0.8, 0.12, worldZ(point.y) + 1.2);
      island.material = sand;
      const beacon = MeshBuilder.CreateCylinder(`${name}-beacon`, { diameter: 0.25, height: 1.3, tessellation: 6 }, scene);
      beacon.position.set(island.position.x, 0.85, island.position.z);
      beacon.material = marker;
    }
    for (let y = 0; y < VOYAGE_HEIGHT; y += 1) {
      for (let x = 0; x < VOYAGE_WIDTH; x += 1) {
        if (voyageHazard(x, y) !== "reef") continue;
        const rock = MeshBuilder.CreatePolyhedron(`reef-${x}-${y}`, { type: 1, size: 1.1 }, scene);
        rock.position.set(worldX(x), 0.4, worldZ(y));
        rock.scaling.y = 0.7;
        rock.material = stone;
      }
    }
    const pirate = new TransformNode("pirate", scene);
    pirate.position.set(worldX(VOYAGE_PIRATE.x), 0.2, worldZ(VOYAGE_PIRATE.y));
    const hull = MeshBuilder.CreateBox("pirate-hull", { width: 1.4, height: 0.5, depth: 2.5 }, scene);
    hull.parent = pirate;
    hull.material = dark;
    const mast = MeshBuilder.CreateCylinder("pirate-mast", { height: 2, diameter: 0.1 }, scene);
    mast.parent = pirate;
    mast.position.y = 1.2;
    mast.material = dark;
    const flag = MeshBuilder.CreateBox("pirate-flag", { width: 1.2, height: 1, depth: 0.05 }, scene);
    flag.parent = pirate;
    flag.position.y = 1.5;
    flag.material = sail;

    const response = await fetch(modelUrl("kernelcad-quest-kit/cargo-ship.glb"), { signal });
    if (!response.ok) throw new Error(`Cargo ship model request failed: ${response.status}.`);
    const model = new File([await response.blob()], "cargo-ship.glb", { type: "model/gltf-binary" });
    signal.throwIfAborted();
    const imported = await SceneLoader.ImportMeshAsync("", "", model, scene);
    signal.throwIfAborted();
    const parts = imported.meshes.filter((mesh): mesh is Mesh => mesh instanceof Mesh && mesh.getTotalVertices() > 0);
    const ship = mergeShipMeshes(parts);
    if (ship.material) ship.material.backFaceCulling = false;
    ship.computeWorldMatrix(true);
    const bounds = ship.getBoundingInfo().boundingBox;
    const min = bounds.minimumWorld.clone();
    const max = bounds.maximumWorld.clone();
    const size = max.subtract(min);
    const extent = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(extent) || extent <= 0) throw new Error("Cargo ship model has invalid bounds.");
    const boat = new TransformNode("cargo-boat", scene);
    const pointer = MeshBuilder.CreateTorus("boat-marker", { diameter: 3, thickness: 0.12, tessellation: 32 }, scene);
    pointer.parent = boat;
    pointer.position.y = 0.1;
    pointer.material = marker;
    ship.parent = boat;
    ship.scaling.setAll(2.4 / extent);
    ship.position.set(-(min.x + max.x) / 2 * ship.scaling.x, -min.y * ship.scaling.y, -(min.z + max.z) / 2 * ship.scaling.z);
    boat.position.set(worldX(initial.x), 0.05, worldZ(initial.y));
    let target = boat.position.clone();

    const contextLost = () => onContextLost();
    engine.onContextLostObservable.add(contextLost);
    engine.runRenderLoop(() => {
      const fraction = Math.min(1, engine.getDeltaTime() / 220);
      Vector3.LerpToRef(boat.position, target, fraction, boat.position);
      scene.render();
    });
    const resize = () => engine.resize();
    window.addEventListener("resize", resize);
    return {
      setPosition(point) {
        const next = new Vector3(worldX(point.x), 0.05, worldZ(point.y));
        const dx = next.x - target.x;
        const dz = next.z - target.z;
        if (dx || dz) boat.rotation.y = Math.atan2(dx, dz) - Math.PI / 2;
        target = next;
      },
      setHeading(heading) {
        boat.rotation.y = heading;
      },
      dispose() {
        window.removeEventListener("resize", resize);
        engine.onContextLostObservable.removeCallback(contextLost);
        engine.stopRenderLoop();
        scene.dispose();
        engine.dispose();
      },
    };
  } catch (error) {
    scene.dispose();
    engine.dispose();
    throw error;
  }
}
