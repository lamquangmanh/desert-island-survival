import type { PerfStats } from "./IslandScene";

export interface DevicePerformanceBudget {
  name: "low" | "balanced" | "high";
  maxFrameTimeP95Ms: number;
  minFps: number;
  maxDrawCalls: number;
  maxActiveTriangles: number;
}

export const DEVICE_PERFORMANCE_BUDGETS: Record<DevicePerformanceBudget["name"], DevicePerformanceBudget> = {
  low: { name: "low", maxFrameTimeP95Ms: 22, minFps: 30, maxDrawCalls: 90, maxActiveTriangles: 180_000 },
  balanced: { name: "balanced", maxFrameTimeP95Ms: 16.7, minFps: 45, maxDrawCalls: 140, maxActiveTriangles: 260_000 },
  high: { name: "high", maxFrameTimeP95Ms: 12, minFps: 55, maxDrawCalls: 180, maxActiveTriangles: 320_000 },
};

export function performanceViolations(profile: DevicePerformanceBudget["name"], stats: PerfStats): string[] {
  const budget = DEVICE_PERFORMANCE_BUDGETS[profile];
  const violations: string[] = [];
  if (stats.frameTimeP95Ms > budget.maxFrameTimeP95Ms) violations.push("frameP95");
  if (stats.fps < budget.minFps) violations.push("fps");
  if (stats.drawCalls > budget.maxDrawCalls) violations.push("drawCalls");
  if (stats.activeTriangles > budget.maxActiveTriangles) violations.push("triangles");
  return violations;
}
