import * as THREE from "three";
import type { WorldData } from "./world";
import { terrainHeight } from "./world";

export interface PlayerState {
  x: number;
  z: number;
  yaw: number;
  cameraDistance: number;
  moveX: number;
  moveZ: number;
}

export interface RendererStats {
  drawCalls: number;
  triangles: number;
}

export interface RendererScene {
  render(player: PlayerState, elapsedSeconds: number): RendererStats;
  hideCollectible(index: number): void;
  resize(): void;
  dispose(): void;
}

function setInstanceMatrices(
  mesh: THREE.InstancedMesh,
  instances: Array<[number, number, number, number]>,
  yOffset: number,
): void {
  const dummy = new THREE.Object3D();
  instances.forEach(([x, y, z, scale], index) => {
    dummy.position.set(x, y + yOffset * scale, z);
    dummy.rotation.set(0, index * 0.37, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
}

function addCharacter(scene: THREE.Scene): {
  root: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const root = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x426b78, roughness: 0.9 });
  const skinMaterial = new THREE.MeshStandardMaterial({ color: 0xe7b98d, roughness: 0.95 });
  const pantsMaterial = new THREE.MeshStandardMaterial({ color: 0x37423c, roughness: 1 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1, 0.42), bodyMaterial);
  torso.position.y = 1.35;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), skinMaterial);
  head.position.y = 2.05;
  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.72, 6), skinMaterial);
  const rightArm = leftArm.clone();
  leftArm.position.set(-0.49, 1.37, 0);
  rightArm.position.set(0.49, 1.37, 0);
  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.78, 6), pantsMaterial);
  const rightLeg = leftLeg.clone();
  leftLeg.position.set(-0.2, 0.52, 0);
  rightLeg.position.set(0.2, 0.52, 0);
  root.add(torso, head, leftArm, rightArm, leftLeg, rightLeg);
  scene.add(root);
  return { root, leftArm, rightArm, leftLeg, rightLeg };
}

export function createThreeScene(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  data: WorldData,
  drawCounter: { reset(): void; count(): number; triangles(): number },
): RendererScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fcde0);
  scene.fog = new THREE.Fog(0x9fcde0, 100, 230);
  const camera = new THREE.PerspectiveCamera(60, 1280 / 720, 0.1, 400);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    context,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(1);
  renderer.setSize(1280, 720, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene.add(new THREE.HemisphereLight(0xd8efff, 0x59644b, 1.55));
  const sunlight = new THREE.DirectionalLight(0xffedc4, 2.1);
  sunlight.position.set(-42, 75, 32);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(1024, 1024);
  sunlight.shadow.camera.left = -90;
  sunlight.shadow.camera.right = 90;
  sunlight.shadow.camera.top = 90;
  sunlight.shadow.camera.bottom = -90;
  sunlight.shadow.normalBias = 0.035;
  scene.add(sunlight);

  const terrainGeometry = new THREE.BufferGeometry();
  terrainGeometry.setAttribute("position", new THREE.BufferAttribute(data.terrainPositions, 3));
  terrainGeometry.setAttribute("color", new THREE.BufferAttribute(data.terrainColors, 3));
  terrainGeometry.setIndex(Array.from(data.terrainIndices));
  terrainGeometry.computeVertexNormals();
  const terrain = new THREE.Mesh(
    terrainGeometry,
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 1,
      flatShading: true,
    }),
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 180),
    new THREE.MeshStandardMaterial({
      color: 0x3c9fbe,
      roughness: 0.28,
      metalness: 0.08,
      transparent: true,
      opacity: 0.76,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.04;
  scene.add(water);

  const trunkGeometry = new THREE.CylinderGeometry(0.2, 0.32, 3.2, 6);
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x765034, roughness: 1 });
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, data.trees.length);
  setInstanceMatrices(trunks, data.trees, 1.6);
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  scene.add(trunks);

  const canopyGeometry = new THREE.ConeGeometry(1.7, 4.2, 7);
  const canopyMaterial = new THREE.MeshStandardMaterial({ color: 0x306b42, roughness: 1 });
  const canopies = new THREE.InstancedMesh(canopyGeometry, canopyMaterial, data.trees.length);
  setInstanceMatrices(canopies, data.trees, 4.2);
  canopies.castShadow = true;
  canopies.receiveShadow = true;
  scene.add(canopies);

  const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
  const rocks = new THREE.InstancedMesh(
    rockGeometry,
    new THREE.MeshStandardMaterial({ color: 0x777e70, roughness: 1, flatShading: true }),
    data.rocks.length,
  );
  setInstanceMatrices(rocks, data.rocks, 0.55);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  scene.add(rocks);

  const shrubGeometry = new THREE.IcosahedronGeometry(0.9, 0);
  const shrubs = new THREE.InstancedMesh(
    shrubGeometry,
    new THREE.MeshStandardMaterial({ color: 0x537d43, roughness: 1, flatShading: true }),
    data.shrubs.length,
  );
  setInstanceMatrices(shrubs, data.shrubs, 0.5);
  shrubs.castShadow = true;
  scene.add(shrubs);

  const collectibleGeometry = new THREE.IcosahedronGeometry(0.42, 0);
  const collectibleMaterial = new THREE.MeshStandardMaterial({
    color: 0xe1b54e,
    emissive: 0x60400b,
    roughness: 0.65,
  });
  const collectibles = data.collectibles.map(([x, y, z]) => {
    const mesh = new THREE.Mesh(collectibleGeometry, collectibleMaterial);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  });

  const character = addCharacter(scene);

  return {
    render(player, elapsedSeconds) {
      character.root.position.set(player.x, terrainHeight(player.x, player.z), player.z);
      if (Math.hypot(player.moveX, player.moveZ) > 0.02) {
        character.root.rotation.y = Math.atan2(player.moveX, player.moveZ);
      }
      const walking = Math.min(1, Math.hypot(player.moveX, player.moveZ));
      const swing = Math.sin(elapsedSeconds * 9) * 0.55 * walking;
      character.leftArm.rotation.x = swing;
      character.rightArm.rotation.x = -swing;
      character.leftLeg.rotation.x = -swing;
      character.rightLeg.rotation.x = swing;

      collectibles.forEach((mesh, index) => {
        if (mesh.visible) {
          mesh.position.y = data.collectibles[index][1] + Math.sin(elapsedSeconds * 2 + index) * 0.12;
          mesh.rotation.y += 0.012;
        }
      });

      const target = new THREE.Vector3(player.x, terrainHeight(player.x, player.z) + 1.2, player.z);
      camera.position.set(
        player.x + Math.sin(player.yaw) * player.cameraDistance,
        target.y + player.cameraDistance * 0.34 + 1.2,
        player.z + Math.cos(player.yaw) * player.cameraDistance,
      );
      camera.lookAt(target);

      drawCounter.reset();
      renderer.render(scene, camera);
      return { drawCalls: drawCounter.count(), triangles: drawCounter.triangles() };
    },
    hideCollectible(index) {
      collectibles[index]?.removeFromParent();
    },
    resize() {
      renderer.setSize(1280, 720, false);
      camera.aspect = 1280 / 720;
      camera.updateProjectionMatrix();
    },
    dispose() {
      renderer.dispose();
      scene.clear();
    },
  };
}
