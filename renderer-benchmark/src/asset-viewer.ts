import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Node,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import type { AnimationGroup } from "@babylonjs/core";
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders/glTF";
import { assetManifest, type AssetCategory, type AssetManifestEntry } from "./assets";

const canvas = getElement<HTMLCanvasElement>("#asset-scene");
const statusElement = getElement<HTMLElement>("#load-status");
const listElement = getElement<HTMLDivElement>("#asset-list");
const categoryFilter = getElement<HTMLSelectElement>("#category-filter");
const searchInput = getElement<HTMLInputElement>("#asset-search");
const selectedTitle = getElement<HTMLHeadingElement>("#selected-title");
const animationSelect = getElement<HTMLSelectElement>("#animation-select");
const animationButton = getElement<HTMLButtonElement>("#toggle-animation");
const animationSpeed = getElement<HTMLInputElement>("#animation-speed");
const speedValue = getElement<HTMLOutputElement>("#speed-value");
const normalizeCheckbox = getElement<HTMLInputElement>("#normalize-size");
const resetCameraButton = getElement<HTMLButtonElement>("#reset-camera");

const columns = 7;
const spacing = 8;
const normalizedExtent = 2.8;
const engine = new Engine(canvas, true, { antialias: true, adaptToDeviceRatio: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.055, 0.095, 0.105, 1);
scene.ambientColor = new Color3(0.22, 0.22, 0.22);

const hemisphere = new HemisphericLight("viewer-hemisphere", new Vector3(0, 1, 0), scene);
hemisphere.intensity = 0.95;
hemisphere.groundColor = new Color3(0.2, 0.25, 0.22);
const sunlight = new DirectionalLight("viewer-sun", new Vector3(-0.45, -1, 0.35), scene);
sunlight.position = new Vector3(20, 35, -20);
sunlight.intensity = 1.2;

const gridRows = Math.ceil(assetManifest.length / columns);
const ground = MeshBuilder.CreateGround("viewer-ground", {
  width: columns * spacing + spacing,
  height: gridRows * spacing + spacing,
}, scene);
const groundMaterial = new StandardMaterial("viewer-ground-material", scene);
groundMaterial.diffuseColor = new Color3(0.14, 0.2, 0.2);
groundMaterial.specularColor = Color3.Black();
ground.material = groundMaterial;

const selectionRing = MeshBuilder.CreateTorus("selection-ring", {
  diameter: 5.7,
  thickness: 0.055,
  tessellation: 48,
}, scene);
const selectionMaterial = new StandardMaterial("selection-material", scene);
selectionMaterial.emissiveColor = new Color3(0.3, 0.85, 0.65);
selectionMaterial.disableLighting = true;
selectionRing.material = selectionMaterial;
selectionRing.position.y = 0.025;
selectionRing.isPickable = false;

const sceneCenter = new Vector3(0, -1.5, 0);
const camera = new ArcRotateCamera("viewer-camera", Math.PI / 2, 0.85, 78, sceneCenter, scene);
camera.lowerRadiusLimit = 3.5;
camera.upperRadiusLimit = 110;
camera.wheelPrecision = 35;
camera.panningSensibility = 75;
camera.attachControl(canvas, true);

interface LoadedAsset {
  manifest: AssetManifestEntry;
  pivot: TransformNode;
  animations: AnimationGroup[];
  originalMinimum: Vector3;
  originalMaximum: Vector3;
  centerX: number;
  centerZ: number;
}

interface FailedAsset {
  manifest: AssetManifestEntry;
  reason: string;
}

const loadedAssets: LoadedAsset[] = [];
const failedAssets: FailedAsset[] = [];
let selectedAsset: LoadedAsset | undefined;
let selectedAnimation: AnimationGroup | undefined;
let animationIsPlaying = true;

function getElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Asset viewer is missing ${selector}.`);
  return element;
}

function gridPosition(index: number): { x: number; z: number } {
  const column = index % columns;
  const row = Math.floor(index / columns);
  const rowCenter = (gridRows - 1) / 2;
  return {
    x: (column - (columns - 1) / 2) * spacing,
    z: (rowCenter - row) * spacing,
  };
}

function applyModelScale(asset: LoadedAsset): void {
  const size = asset.originalMaximum.subtract(asset.originalMinimum);
  const largestExtent = Math.max(size.x, size.y, size.z);
  const scale = normalizeCheckbox.checked && largestExtent > 0
    ? normalizedExtent / largestExtent
    : 1;
  asset.pivot.scaling.setAll(scale);
  asset.pivot.position.set(
    asset.centerX - ((asset.originalMinimum.x + asset.originalMaximum.x) / 2) * scale,
    -asset.originalMinimum.y * scale,
    asset.centerZ - ((asset.originalMinimum.z + asset.originalMaximum.z) / 2) * scale,
  );
}

function refreshAssetList(): void {
  const category = categoryFilter.value as AssetCategory | "all";
  const query = searchInput.value.trim().toLocaleLowerCase();
  listElement.replaceChildren();

  const visibleAssets = loadedAssets.filter(({ manifest }) =>
    (category === "all" || manifest.category === category) &&
    `${manifest.label} ${manifest.file}`.toLocaleLowerCase().includes(query),
  );

  for (const asset of visibleAssets) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "asset-list-item";
    button.textContent = asset.manifest.label;
    button.title = asset.manifest.file;
    button.setAttribute("aria-pressed", `${asset === selectedAsset}`);
    button.addEventListener("click", () => selectAsset(asset));
    listElement.append(button);
  }

  for (const failed of failedAssets) {
    if (category !== "all" && failed.manifest.category !== category) continue;
    if (!`${failed.manifest.label} ${failed.manifest.file}`.toLocaleLowerCase().includes(query)) continue;
    const item = document.createElement("div");
    item.className = "asset-list-item asset-load-error";
    item.textContent = `${failed.manifest.label} · lỗi tải`;
    item.title = `${failed.manifest.file}: ${failed.reason}`;
    listElement.append(item);
  }
}

function focusAsset(asset: LoadedAsset): void {
  camera.setTarget(new Vector3(asset.centerX, 1.1, asset.centerZ));
  camera.radius = 8.5;
  selectionRing.position.x = asset.centerX;
  selectionRing.position.z = asset.centerZ;
}

function setSelectedAnimation(index: number): void {
  if (!selectedAsset) return;
  for (const group of selectedAsset.animations) group.stop();
  selectedAnimation = selectedAsset.animations[index];
  if (!selectedAnimation) {
    animationIsPlaying = false;
    animationButton.disabled = true;
    animationButton.textContent = "Không có animation";
    return;
  }
  selectedAnimation.start(true, Number(animationSpeed.value));
  animationIsPlaying = true;
  animationButton.disabled = false;
  animationButton.textContent = "Tạm dừng";
}

function selectAsset(asset: LoadedAsset, focusCamera = true): void {
  selectedAsset = asset;
  selectedTitle.textContent = asset.manifest.label;
  if (focusCamera) {
    focusAsset(asset);
  } else {
    selectionRing.position.x = asset.centerX;
    selectionRing.position.z = asset.centerZ;
  }
  refreshAssetList();
  animationSelect.replaceChildren();

  if (asset.animations.length === 0) {
    animationSelect.add(new Option("Model này không có animation", ""));
    animationSelect.disabled = true;
    selectedAnimation = undefined;
    animationIsPlaying = false;
    animationButton.disabled = true;
    animationButton.textContent = "Không có animation";
    return;
  }

  const preferredIndex = Math.max(
    0,
    asset.animations.findIndex((group) => group.name.toLocaleLowerCase() === "idle"),
  );
  asset.animations.forEach((group, index) => {
    animationSelect.add(new Option(group.name || `Animation ${index + 1}`, `${index}`));
  });
  animationSelect.disabled = false;
  animationSelect.value = `${preferredIndex}`;
  setSelectedAnimation(preferredIndex);
}

async function loadAsset(manifest: AssetManifestEntry, index: number): Promise<void> {
  const rootUrl = `/models/${manifest.folder}/`;
  const result = await SceneLoader.ImportMeshAsync("", rootUrl, manifest.file, scene);
  const importedNodes = [...new Set<Node>([...result.meshes, ...result.transformNodes])];
  const importedSet = new Set<Node>(importedNodes);
  const pivot = new TransformNode(`asset-pivot-${manifest.id}`, scene);
  const roots = importedNodes.filter((node) => !node.parent || !importedSet.has(node.parent));
  for (const root of roots) root.parent = pivot;

  let minimum = new Vector3(Infinity, Infinity, Infinity);
  let maximum = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const mesh of result.meshes) {
    if (mesh.getTotalVertices() === 0) continue;
    mesh.computeWorldMatrix(true);
    const bounds = mesh.getBoundingInfo().boundingBox;
    minimum = Vector3.Minimize(minimum, bounds.minimumWorld);
    maximum = Vector3.Maximize(maximum, bounds.maximumWorld);
  }
  if (!Number.isFinite(minimum.x) || !Number.isFinite(maximum.y)) {
    throw new Error("Model contains no visible mesh bounds.");
  }

  const position = gridPosition(index);
  const asset: LoadedAsset = {
    manifest,
    pivot,
    animations: result.animationGroups,
    originalMinimum: minimum,
    originalMaximum: maximum,
    centerX: position.x,
    centerZ: position.z,
  };
  applyModelScale(asset);
  const idleAnimation = asset.animations.find((group) => group.name.toLocaleLowerCase() === "idle");
  idleAnimation?.start(true, Number(animationSpeed.value));
  loadedAssets.push(asset);
}

async function loadAllAssets(): Promise<void> {
  for (const [index, manifest] of assetManifest.entries()) {
    statusElement.textContent = `Đang tải ${index + 1}/${assetManifest.length}: ${manifest.file}`;
    try {
      await loadAsset(manifest, index);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`Could not load ${manifest.file}`, error);
      failedAssets.push({ manifest, reason });
    }
    refreshAssetList();
  }

  if (failedAssets.length > 0) {
    statusElement.textContent =
      `Đã tải ${loadedAssets.length}/${assetManifest.length}; ${failedAssets.length} model lỗi — xem danh sách để biết chi tiết.`;
  } else {
    statusElement.textContent = `Đã tải đủ ${loadedAssets.length} model vào scene.`;
  }

  const firstCharacter = loadedAssets.find(({ manifest }) => manifest.id === "character-male-a");
  const firstAsset = firstCharacter ?? loadedAssets[0];
  if (firstAsset) selectAsset(firstAsset, false);
}

categoryFilter.addEventListener("change", refreshAssetList);
searchInput.addEventListener("input", refreshAssetList);
animationSelect.addEventListener("change", () => setSelectedAnimation(Number(animationSelect.value)));
animationButton.addEventListener("click", () => {
  if (!selectedAnimation) return;
  if (animationIsPlaying) {
    selectedAnimation.pause();
    animationIsPlaying = false;
    animationButton.textContent = "Phát tiếp";
  } else {
    selectedAnimation.play(true);
    selectedAnimation.speedRatio = Number(animationSpeed.value);
    animationIsPlaying = true;
    animationButton.textContent = "Tạm dừng";
  }
});
animationSpeed.addEventListener("input", () => {
  const speed = Number(animationSpeed.value);
  speedValue.value = `${speed}×`;
  if (selectedAnimation) selectedAnimation.speedRatio = speed;
});
normalizeCheckbox.addEventListener("change", () => {
  loadedAssets.forEach(applyModelScale);
});
resetCameraButton.addEventListener("click", () => {
  camera.setTarget(sceneCenter);
  camera.radius = 78;
});

engine.runRenderLoop(() => scene.render());
window.addEventListener("resize", () => engine.resize());
window.addEventListener("pagehide", () => {
  scene.dispose();
  engine.dispose();
}, { once: true });

await loadAllAssets();
