import { afterAll, beforeAll, describe, expect, it } from "vitest";
import i18n, { LANGUAGES } from "../../i18n";
import { itemName } from "../../i18n/game-text";
import { ApiError } from "../api/http";
import { ERROR_CODES, type ErrorParams } from "../game-data/error-codes";
import { errorText, translateErrorCode } from "./translate-error";

describe("server error codes", () => {
  const original = i18n.language;
  beforeAll(() => i18n.changeLanguage("en"));
  afterAll(() => i18n.changeLanguage(original));

  it.each(LANGUAGES.map((language) => [language.code, language.resource]))(
    "%s translates every code the server can return",
    (_code, resource) => {
      const codes = resource.errors.codes as Record<string, string>;
      expect(ERROR_CODES.filter((code) => !codes[code])).toEqual([]);
    },
  );

  it("formats ids in params into translated names", () => {
    expect(
      translateErrorCode("INSUFFICIENT_ITEMS", {
        items: [
          { item: "wood", missing: 3 },
          { item: "iron_ore", missing: 1 },
        ],
      }),
    ).toBe(
      `Missing materials: ${itemName("wood")} ×3, ${itemName("iron_ore")} ×1.`,
    );
    expect(translateErrorCode("TOOL_REQUIRED", { tool: "stone_axe" })).toBe(
      `You need to hold a ${itemName("stone_axe")}.`,
    );
  });

  it("prefers the code over the server's developer message", () => {
    const coded = new ApiError("dev text", 422, "TOOL_REQUIRED", {
      tool: "stone_axe",
    });
    expect(errorText(coded)).toBe(
      i18n.t("errors.codes.TOOL_REQUIRED", { tool: itemName("stone_axe") }),
    );
    expect(errorText(new Error("network down"))).toBe("network down");
  });

  it.each(["en", "vi"])("formats missing, unknown and known prerequisites in %s", async (language) => {
    await i18n.changeLanguage(language);
    try {
      const cases: ErrorParams[] = [{}, { requirement: "unknown_flag" }, { requirement: 42 }];
      for (const params of cases) {
        expect(translateErrorCode("PREREQUISITE_REQUIRED", params))
          .toBe(i18n.t("errors.codes.PREREQUISITE_REQUIRED", { requirement: i18n.t("errors.previousStep") }));
      }
      expect(translateErrorCode("PREREQUISITE_REQUIRED", { requirement: "q19_sensor" }))
        .toContain(i18n.t("quests.Q19.objectives.q19_sensor"));
      expect(translateErrorCode("PREREQUISITE_REQUIRED", { flag: "q24_bio" }))
        .toContain(i18n.t("quests.Q24.objectives.q24_bio"));
      expect(translateErrorCode("PREREQUISITE_REQUIRED", { requirement: "ex06_retreat" }))
        .toContain(i18n.t("exploration.ex06_retreat"));
      expect(translateErrorCode("PREREQUISITE_REQUIRED", { requirement: "injured" }))
        .toContain(i18n.t("errors.requirements.injured"));
      expect(translateErrorCode("ALREADY_COMPLETED", {})).not.toContain("{{");
    } finally {
      await i18n.changeLanguage("en");
    }
  });
});
