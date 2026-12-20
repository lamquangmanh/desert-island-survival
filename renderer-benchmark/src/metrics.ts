export interface BenchmarkResult {
  engine: string;
  workload: string;
  timestamp: string;
  durationSeconds: number;
  frameCount: number;
  fpsP50: number;
  fpsP5: number;
  frameMsP50: number;
  frameMsP95: number;
  drawCallsP50: number;
  drawCallsP95: number;
  trianglesPerFrame: number;
  startupMs: number;
  heapBeforeMb: number | null;
  heapAfterMb: number | null;
}

export interface FrameInfo {
  drawCalls: number;
  triangles: number;
}

type FrameSample = { frameMs: number; drawCalls: number; triangles: number };

function percentile(sorted: number[], ratio: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * ratio))];
}

function heapMb(): number | null {
  const memory = (performance as Performance & {
    memory?: { usedJSHeapSize: number };
  }).memory;
  return memory ? memory.usedJSHeapSize / 1024 / 1024 : null;
}

export class BenchmarkRecorder {
  private samples: FrameSample[] = [];
  private startAt = 0;
  private measureAt = 0;
  private durationMs = 0;
  private beforeHeap: number | null = null;
  private readonly startupMs: number;
  private running = false;
  private lastPaintAt = 0;
  private lastStatusAt = 0;
  private latestFps = 0;

  get isRunning(): boolean {
    return this.running;
  }

  constructor(
    private readonly engine: string,
    private readonly workload: string,
    startupMs: number,
    private readonly onStatus: (text: string) => void,
    private readonly onResult: (result: BenchmarkResult) => void,
  ) {
    this.startupMs = startupMs;
  }

  begin(durationSeconds: number): void {
    this.samples = [];
    this.durationMs = durationSeconds * 1000;
    this.startAt = performance.now();
    this.measureAt = this.startAt + 3000;
    this.beforeHeap = heapMb();
    this.running = true;
    this.onStatus(`Làm nóng 3 giây, sau đó đo ${durationSeconds} giây…`);
  }

  frame(now: number, info: FrameInfo): void {
    if (this.lastPaintAt > 0) {
      const frameMs = now - this.lastPaintAt;
      this.latestFps = 1000 / frameMs;
      if (this.running && now >= this.measureAt) {
        this.samples.push({ frameMs, drawCalls: info.drawCalls, triangles: info.triangles });
      }
    }
    this.lastPaintAt = now;

    if (this.running && now - this.lastStatusAt >= 500) {
      this.lastStatusAt = now;
      this.onStatus(`${this.latestFps.toFixed(0)} FPS · ${info.drawCalls} draw calls`);
    }

    if (this.running && now >= this.measureAt + this.durationMs) {
      this.finish();
    }
  }

  private finish(): void {
    this.running = false;
    const frameTimes = this.samples.map((sample) => sample.frameMs).sort((a, b) => a - b);
    const drawCalls = this.samples.map((sample) => sample.drawCalls).sort((a, b) => a - b);
    const triangles = this.samples.map((sample) => sample.triangles).sort((a, b) => a - b);
    const heapAfter = heapMb();
    const result: BenchmarkResult = {
      engine: this.engine,
      workload: this.workload,
      timestamp: new Date().toISOString(),
      durationSeconds: this.durationMs / 1000,
      frameCount: frameTimes.length,
      fpsP50: 1000 / percentile(frameTimes, 0.5),
      fpsP5: 1000 / percentile(frameTimes, 0.95),
      frameMsP50: percentile(frameTimes, 0.5),
      frameMsP95: percentile(frameTimes, 0.95),
      drawCallsP50: percentile(drawCalls, 0.5),
      drawCallsP95: percentile(drawCalls, 0.95),
      trianglesPerFrame: percentile(triangles, 0.5),
      startupMs: this.startupMs,
      heapBeforeMb: this.beforeHeap,
      heapAfterMb: heapAfter,
    };
    localStorage.setItem("renderer-benchmark:last-result", JSON.stringify(result, null, 2));
    this.onResult(result);
  }
}
