export interface DeviceProfileInput {
  deviceMemory?: number;
  hardwareConcurrency?: number;
  prefersReducedMotion?: boolean;
}

export function rendererProfile(input: DeviceProfileInput): {
  name: "low" | "balanced" | "high";
  hardwareScale: number;
  waterResolution: number;
} {
  const memory = input.deviceMemory ?? 8;
  const cores = input.hardwareConcurrency ?? 8;
  if (input.prefersReducedMotion || memory <= 2 || cores <= 2) {
    return { name: "low", hardwareScale: 1.35, waterResolution: 256 };
  }
  if (memory <= 4 || cores <= 4) {
    return { name: "balanced", hardwareScale: 1.15, waterResolution: 512 };
  }
  return { name: "high", hardwareScale: 1, waterResolution: 1024 };
}
