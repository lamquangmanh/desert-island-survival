import "./style.css";
import { instrumentDrawCalls } from "./draw-counter";
import { BenchmarkRecorder, type BenchmarkResult } from "./metrics";
import { createWorldData, type Workload } from "./world";
import type { PlayerState, RendererScene } from "./three-scene";

const startupStartedAt = performance.now();
function getElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Benchmark UI is missing ${selector}.`);
  return element;
}

const canvas = getElement<HTMLCanvasElement>("#scene");
const engineSelect = getElement<HTMLSelectElement>("#engine");
const workloadSelect = getElement<HTMLSelectElement>("#workload");
const durationSelect = getElement<HTMLSelectElement>("#duration");
const testButton = getElement<HTMLButtonElement>("#run-test");
const reloadButton = getElement<HTMLButtonElement>("#reset-scene");
const downloadButton = getElement<HTMLButtonElement>("#download");
const fpsElement = getElement<HTMLElement>("#fps-live");
const drawCallsElement = getElement<HTMLElement>("#draw-calls");
const startupElement = getElement<HTMLElement>("#startup");
const collectedElement = getElement<HTMLElement>("#collected");
const heapElement = getElement<HTMLElement>("#heap");
const measurementElement = getElement<HTMLElement>("#measurement");
const titleElement = getElement<HTMLElement>("#engine-title");
const rendererLabel = getElement<HTMLElement>("#renderer-label");

const params = new URLSearchParams(location.search);
const engineName = params.get("engine") === "three" ? "three" : "babylon";
const workload: Workload = params.get("workload") === "stress" ? "stress" : "standard";
engineSelect.value = engineName;
workloadSelect.value = workload;
titleElement.textContent = engineName === "three" ? "Three.js" : "Babylon.js";
rendererLabel.textContent = `${titleElement.textContent} · WebGL2`;

const gl = canvas.getContext("webgl2", {
  alpha: false,
  antialias: true,
  powerPreference: "high-performance",
  premultipliedAlpha: false,
  preserveDrawingBuffer: false,
});
if (!gl) throw new Error("This browser does not provide WebGL2.");
const drawCounter = instrumentDrawCalls(gl);
const world = createWorldData(workload);

let renderer: RendererScene;
if (engineName === "three") {
  const { createThreeScene } = await import("./three-scene");
  renderer = createThreeScene(canvas, gl, world, drawCounter);
} else {
  const { createBabylonScene } = await import("./babylon-scene");
  renderer = createBabylonScene(canvas, world, drawCounter);
}

const startupMs = performance.now() - startupStartedAt;
startupElement.textContent = `${startupMs.toFixed(0)} ms`;
const initialHeap = readHeapMb();
heapElement.textContent = initialHeap === null ? "API không hỗ trợ" : `${initialHeap.toFixed(1)} MB`;

const player: PlayerState = {
  x: 0,
  z: 16,
  yaw: 0,
  cameraDistance: 8,
  moveX: 0,
  moveZ: 0,
};
const keys = new Set<string>();
const collected = new Set<number>();
let collectedCount = 0;
let recorder: BenchmarkRecorder | undefined;
let lastFrameAt = performance.now();
let elapsed = 0;
let lastHudAt = 0;
let dragPointerId: number | null = null;
let lastPointerX = 0;

function readHeapMb(): number | null {
  const memory = (performance as Performance & {
    memory?: { usedJSHeapSize: number };
  }).memory;
  return memory ? memory.usedJSHeapSize / 1024 / 1024 : null;
}

function updateLocation(): void {
  const next = new URL(location.href);
  next.searchParams.set("engine", engineSelect.value);
  next.searchParams.set("workload", workloadSelect.value);
  location.href = next.toString();
}

engineSelect.addEventListener("change", updateLocation);
workloadSelect.addEventListener("change", updateLocation);
reloadButton.addEventListener("click", () => location.reload());

window.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLButtonElement) return;
  keys.add(event.code);
  if (event.code === "KeyE") {
    const candidate = world.collectibles
      .map(([x, , z], index) => ({ index, distance: Math.hypot(player.x - x, player.z - z) }))
      .filter(({ index, distance }) => !collected.has(index) && distance < 2.8)
      .sort((a, b) => a.distance - b.distance)[0];
    if (candidate) {
      collected.add(candidate.index);
      renderer.hideCollectible(candidate.index);
      collectedCount += 1;
      collectedElement.textContent = `${collectedCount} / ${world.collectibles.length}`;
    }
  }
  if (event.code.startsWith("Arrow") || event.code === "Space") event.preventDefault();
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());

canvas.addEventListener("pointerdown", (event) => {
  dragPointerId = event.pointerId;
  lastPointerX = event.clientX;
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", (event) => {
  if (dragPointerId !== event.pointerId) return;
  player.yaw -= (event.clientX - lastPointerX) * 0.006;
  lastPointerX = event.clientX;
});
canvas.addEventListener("pointerup", (event) => {
  if (dragPointerId === event.pointerId) dragPointerId = null;
});
canvas.addEventListener("wheel", (event) => {
  player.cameraDistance = Math.max(7, Math.min(20, player.cameraDistance + event.deltaY * 0.008));
  event.preventDefault();
}, { passive: false });

testButton.addEventListener("click", () => {
  recorder = new BenchmarkRecorder(
    engineName,
    workload,
    startupMs,
    (status) => {
      measurementElement.textContent = status;
      testButton.disabled = recorder?.isRunning ?? false;
    },
    (result) => {
      renderResult(result);
      testButton.disabled = false;
    },
  );
  recorder.begin(Number(durationSelect.value));
});

downloadButton.addEventListener("click", () => {
  const results = JSON.parse(localStorage.getItem("renderer-benchmark:results") ?? "[]") as BenchmarkResult[];
  const blob = new Blob([JSON.stringify(results, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "renderer-benchmark-results.json";
  link.click();
  URL.revokeObjectURL(url);
});

function renderResult(result: BenchmarkResult): void {
  const previous = JSON.parse(localStorage.getItem("renderer-benchmark:results") ?? "[]") as BenchmarkResult[];
  const results = [...previous, result];
  localStorage.setItem("renderer-benchmark:results", JSON.stringify(results));
  measurementElement.textContent =
    `Đo ${result.durationSeconds}s · ${result.frameCount} frames\n` +
    `FPS p50 ${result.fpsP50.toFixed(1)} · p5 ${result.fpsP5.toFixed(1)}\n` +
    `Frame p50 ${result.frameMsP50.toFixed(2)}ms · p95 ${result.frameMsP95.toFixed(2)}ms\n` +
    `Draw calls p50 ${result.drawCallsP50} · p95 ${result.drawCallsP95}\n` +
    `Triangles p50 ${result.trianglesPerFrame.toLocaleString()}`;
  heapElement.textContent = result.heapAfterMb === null
    ? "API không hỗ trợ"
    : `${result.heapAfterMb.toFixed(1)} MB`;
  downloadButton.disabled = false;
}

function isBlocked(x: number, z: number): boolean {
  return world.trees.some(([treeX, , treeZ, scale]) =>
    Math.hypot(x - treeX, z - treeZ) < 0.7 * scale,
  );
}

function animate(now: number): void {
  const frameMs = Math.max(1, now - lastFrameAt);
  const delta = Math.min(0.05, frameMs / 1000);
  lastFrameAt = now;
  elapsed += delta;
  const forward = Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
  const side = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
  const magnitude = Math.hypot(forward, side);
  let dx = 0;
  let dz = 0;

  if (magnitude > 0) {
    const normalizedForward = forward / magnitude;
    const normalizedSide = side / magnitude;
    dx = normalizedSide * Math.cos(player.yaw) + normalizedForward * Math.sin(player.yaw);
    dz = normalizedSide * Math.sin(player.yaw) - normalizedForward * Math.cos(player.yaw);
    const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 10 : 6;
    const nextX = player.x + dx * speed * delta;
    const nextZ = player.z + dz * speed * delta;
    const radius = (nextX / 65) ** 2 + (nextZ / 50) ** 2;
    if (radius < 0.92 && !isBlocked(nextX, nextZ)) {
      player.x = nextX;
      player.z = nextZ;
    }
  }

  player.moveX = magnitude > 0 ? dx : 0;
  player.moveZ = magnitude > 0 ? dz : 0;
  const stats = renderer.render(player, elapsed);
  recorder?.frame(now, stats);

  if (now - lastHudAt > 250) {
    lastHudAt = now;
    fpsElement.textContent = stats.drawCalls ? `${(1000 / frameMs).toFixed(0)}` : "—";
    drawCallsElement.textContent = `${stats.drawCalls}`;
    const nearby = world.collectibles.some(([x, , z], index) =>
      !collected.has(index) && Math.hypot(player.x - x, player.z - z) < 2.8,
    );
    rendererLabel.textContent = nearby
      ? `${titleElement.textContent} · E để thu thập`
      : `${titleElement.textContent} · WebGL2`;
  }
  requestAnimationFrame(animate);
}

window.addEventListener("resize", () => renderer.resize());
requestAnimationFrame(animate);

function dispose(): void {
  renderer.dispose();
}
window.addEventListener("pagehide", dispose, { once: true });

