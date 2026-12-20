import { describe, expect, it } from "vitest";
import { rendererProfile } from "./renderer-profile";

describe("renderer profile", () => {
  it("uses low settings for constrained or reduced-motion devices", () => {
    expect(rendererProfile({ deviceMemory: 2, hardwareConcurrency: 2 })).toEqual({
      name: "low", hardwareScale: 1.35, waterResolution: 256,
    });
    expect(rendererProfile({ prefersReducedMotion: true }).name).toBe("low");
  });

  it("uses balanced settings for mid-range devices", () => {
    expect(rendererProfile({ deviceMemory: 4, hardwareConcurrency: 4 }).name).toBe("balanced");
  });

  it("uses high settings for capable devices", () => {
    expect(rendererProfile({ deviceMemory: 8, hardwareConcurrency: 8 }).name).toBe("high");
  });
});
