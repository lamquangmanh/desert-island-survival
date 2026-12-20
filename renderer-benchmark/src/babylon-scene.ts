import {
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  FreeCamera,
  HemisphericLight,
  Matrix,
  Mesh,
  MeshBuilder,
  Quaternion,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexData,
} from "@babylonjs/core";
import type { PlayerState, RendererScene, RendererStats } from "./three-scene";
import type { WorldData } from "./world";
import { terrainHeight } from "./world";

function material(scene: Scene, name: string, hex: string, alpha = 1): StandardMaterial {
  const value = Number.parseInt(hex.slice(1), 16);
  const result = new StandardMaterial(name, scene);
  result.diffuseColor = new Color3(
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  );
  result.alpha = alpha;
  result.specularColor = new Color3(0.08, 0.08, 0.08);
  return result;
}

function addThinInstances(
  mesh: Mesh,
  instances: Array<[number, number, number, number]>,
  yOffset: number,
): void {
  const matrices = new Float32Array(instances.length * 16);
  instances.forEach(([x, y, z, scale], index) => {
    const transform = Matrix.Compose(
      new Vector3(scale, scale, scale),
      Quaternion.RotationAxis(Vector3.Up(), index * 0.37),
      new Vector3(x, y + yOffset * scale, z),
    );
    transform.copyToArray(matrices, index * 16);
  });
  mesh.thinInstanceSetBuffer("matrix", matrices, 16, false);
  mesh.thinInstanceRefreshBoundingInfo(true);
}

function createActor(scene: Scene, root: TransformNode): {
  leftArm: Mesh;
  rightArm: Mesh;
  leftLeg: Mesh;
  rightLeg: Mesh;
} {
  const bodyMaterial = material(scene, "actor-shirt", "#426b78");
  const skinMaterial = material(scene, "actor-skin", "#e7b98d");
  const pantsMaterial = material(scene, "actor-pants", "#37423c");

  const torso = MeshBuilder.CreateBox("actor-torso", { width: 0.75, height: 1, depth: 0.42 }, scene);
  torso.position.y = 1.35;
  torso.material = bodyMaterial;
  torso.parent = root;
  const head = MeshBuilder.CreateSphere("actor-head", { diameter: 0.54, segments: 10 }, scene);
  head.position.y = 2.05;
  head.material = skinMaterial;
  head.parent = root;

  const leftArm = MeshBuilder.CreateCylinder("actor-left-arm", {
    height: 0.72,
    diameterTop: 0.2,
    diameterBottom: 0.26,
    tessellation: 6,
  }, scene);
  const rightArm = leftArm.clone("actor-right-arm");
  if (!rightArm) throw new Error("Could not create the right arm mesh.");
  leftArm.position.set(-0.49, 1.37, 0);
  rightArm.position.set(0.49, 1.37, 0);
  leftArm.material = skinMaterial;
  rightArm.material = skinMaterial;
  leftArm.parent = root;
  rightArm.parent = root;

  const leftLeg = MeshBuilder.CreateCylinder("actor-left-leg", {
    height: 0.78,
    diameterTop: 0.28,
    diameterBottom: 0.24,
    tessellation: 6,
  }, scene);
  const rightLeg = leftLeg.clone("actor-right-leg");
  if (!rightLeg) throw new Error("Could not create the right leg mesh.");
  leftLeg.position.set(-0.2, 0.52, 0);
  rightLeg.position.set(0.2, 0.52, 0);
  leftLeg.material = pantsMaterial;
  rightLeg.material = pantsMaterial;
  leftLeg.parent = root;
  rightLeg.parent = root;
  return { leftArm, rightArm, leftLeg, rightLeg };
}

export function createBabylonScene(
  canvas: HTMLCanvasElement,
  data: WorldData,
  drawCounter: { reset(): void; count(): number; triangles(): number },
): RendererScene {
  const engine = new Engine(canvas, true, {
    adaptToDeviceRatio: false,
    antialias: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  }, false);
  engine.setHardwareScalingLevel(1);
  engine.setSize(1280, 720);

  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.62, 0.80, 0.88, 1);
  scene.fogMode = Scene.FOGMODE_EXP;
  scene.fogDensity = 0.0035;
  scene.fogColor = new Color3(0.62, 0.80, 0.88);

  const hemi = new HemisphericLight("sky-light", new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.9;
  hemi.groundColor = new Color3(0.35, 0.39, 0.29);
  const sunlight = new DirectionalLight("sun-light", new Vector3(0.46, -0.82, -0.35), scene);
  sunlight.position = new Vector3(-42, 75, 32);
  sunlight.intensity = 1.5;
  const shadows = new ShadowGenerator(1024, sunlight);
  shadows.useBlurExponentialShadowMap = true;
  shadows.blurKernel = 16;
  shadows.bias = 0.0005;

  const terrain = new Mesh("terrain", scene);
  const terrainData = new VertexData();
  terrainData.positions = Array.from(data.terrainPositions);
  terrainData.indices = Array.from(data.terrainIndices);
  for (let index = 0; index < terrainData.indices.length; index += 3) {
    [terrainData.indices[index + 1], terrainData.indices[index + 2]] = [
      terrainData.indices[index + 2],
      terrainData.indices[index + 1],
    ];
  }
  terrainData.colors = Array.from(data.terrainColors).flatMap((value, index) =>
    index % 3 === 2 ? [value, 1] : [value],
  );
  VertexData.ComputeNormals(terrainData.positions, terrainData.indices, terrainData.normals = []);
  terrainData.applyToMesh(terrain, false);
  terrain.material = material(scene, "terrain-material", "#ffffff");
  terrain.useVertexColors = true;
  terrain.receiveShadows = true;

  const water = MeshBuilder.CreateGround("water", { width: 220, height: 180 }, scene);
  water.position.y = 0.04;
  water.material = material(scene, "water-material", "#3c9fbe", 0.76);

  const trunk = MeshBuilder.CreateCylinder("tree-trunks", {
    height: 3.2,
    diameterTop: 0.4,
    diameterBottom: 0.64,
    tessellation: 6,
  }, scene);
  trunk.material = material(scene, "trunk-material", "#765034");
  addThinInstances(trunk, data.trees, 1.6);
  trunk.receiveShadows = true;
  shadows.addShadowCaster(trunk, true);

  const canopy = MeshBuilder.CreateCylinder("tree-canopies", {
    height: 4.2,
    diameterTop: 0,
    diameterBottom: 3.4,
    tessellation: 7,
  }, scene);
  canopy.material = material(scene, "canopy-material", "#306b42");
  addThinInstances(canopy, data.trees, 4.2);
  canopy.receiveShadows = true;
  shadows.addShadowCaster(canopy, true);

  const rock = MeshBuilder.CreatePolyhedron("rocks", { type: 2, size: 1 }, scene);
  rock.material = material(scene, "rock-material", "#777e70");
  addThinInstances(rock, data.rocks, 0.55);
  rock.receiveShadows = true;
  shadows.addShadowCaster(rock, true);

  const shrub = MeshBuilder.CreatePolyhedron("shrubs", { type: 1, size: 0.9 }, scene);
  shrub.material = material(scene, "shrub-material", "#537d43");
  addThinInstances(shrub, data.shrubs, 0.5);
  shadows.addShadowCaster(shrub, true);

  const collectibleMaterial = material(scene, "collectible-material", "#e1b54e");
  collectibleMaterial.emissiveColor = new Color3(0.22, 0.14, 0.03);
  const collectibles = data.collectibles.map(([x, y, z], index) => {
    const mesh = MeshBuilder.CreatePolyhedron(`collectible-${index}`, { type: 1, size: 0.42 }, scene);
    mesh.position.set(x, y, z);
    mesh.material = collectibleMaterial;
    shadows.addShadowCaster(mesh);
    return mesh;
  });

  const actorRoot = new TransformNode("actor-root", scene);
  const actor = createActor(scene, actorRoot);
  [actor.leftArm, actor.rightArm, actor.leftLeg, actor.rightLeg].forEach((mesh) =>
    shadows.addShadowCaster(mesh),
  );

  const camera = new FreeCamera("main-camera", new Vector3(0, 8, 24), scene);
  const target = new Vector3(0, 2, 16);
  camera.setTarget(target);
  scene.activeCamera = camera;

  return {
    render(player: PlayerState, elapsedSeconds: number): RendererStats {
      actorRoot.position.set(player.x, terrainHeight(player.x, player.z), player.z);
      if (Math.hypot(player.moveX, player.moveZ) > 0.02) {
        actorRoot.rotation.y = Math.atan2(player.moveX, player.moveZ);
      }
      const walking = Math.min(1, Math.hypot(player.moveX, player.moveZ));
      const swing = Math.sin(elapsedSeconds * 9) * 0.55 * walking;
      actor.leftArm.rotation.x = swing;
      actor.rightArm.rotation.x = -swing;
      actor.leftLeg.rotation.x = -swing;
      actor.rightLeg.rotation.x = swing;

      collectibles.forEach((mesh, index) => {
        if (mesh.isEnabled()) {
          mesh.position.y = data.collectibles[index][1] + Math.sin(elapsedSeconds * 2 + index) * 0.12;
          mesh.rotation.y += 0.012;
        }
      });

      target.set(player.x, terrainHeight(player.x, player.z) + 1.2, player.z);
      camera.position.set(
        player.x + Math.sin(player.yaw) * player.cameraDistance,
        target.y + player.cameraDistance * 0.34 + 1.2,
        player.z + Math.cos(player.yaw) * player.cameraDistance,
      );
      camera.setTarget(target);

      drawCounter.reset();
      scene.render();
      return { drawCalls: drawCounter.count(), triangles: drawCounter.triangles() };
    },
    hideCollectible(index) {
      collectibles[index]?.setEnabled(false);
    },
    resize() {
      engine.setSize(1280, 720);
    },
    dispose() {
      scene.dispose();
      engine.dispose();
    },
  };
}
