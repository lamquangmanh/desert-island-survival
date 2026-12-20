import { describe, expect, it } from "vitest";
import { channelDuration, nextTool } from "./channel";

describe("tool cycling", () => {
  it("reaches the fishing rod when both older tools are owned", () => {
    expect(nextTool({ stone_axe: 1, fishing_rod: 1 }, "stone_pickaxe")).toBe("fishing_rod");
    expect(nextTool({ stone_pickaxe: 1, fishing_rod: 1 }, "stone_axe")).toBe("stone_pickaxe");
    expect(nextTool({ stone_axe: 1, stone_pickaxe: 1 }, "fishing_rod")).toBe("stone_axe");
  });

  describe("crafting duration", () => {
    it("uses short durations for ordinary items and longer ones for complex items", () => {
      expect(channelDuration({ action: "craft_item", target: "rope", label: "" })).toBe(1000);
      expect(channelDuration({ action: "craft_item", target: "stone_axe", label: "" })).toBe(3000);
      expect(channelDuration({ action: "craft_item", target: "warm_coat", label: "" })).toBe(10000);
      expect(channelDuration({ action: "craft_receiver", label: "" })).toBe(5000);
      expect(channelDuration({ action: "equip_item", label: "" })).toBeUndefined();
    });
  });
});
