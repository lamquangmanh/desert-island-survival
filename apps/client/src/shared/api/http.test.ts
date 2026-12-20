import { describe, expect, it } from "vitest";
import { mergeGameSnapshot, parseAccountResponse, parseGameSnapshot } from "./http";
import i18n from "../../i18n";

describe("parseAccountResponse", () => {
  it("requires the persisted character name", () => {
    expect(
      parseAccountResponse({
        account: { id: "account-1", username: "survivor", characterName: "An" },
      }),
    ).toEqual({
      account: { id: "account-1", username: "survivor", characterName: "An" },
    });

    expect(() =>
      parseAccountResponse({
        account: { id: "account-1", username: "survivor" },
      }),
    ).toThrow(i18n.t("errors.invalidAccount"));
  });
});

describe("parseGameSnapshot", () => {
  it("accepts a persisted new-player state", () => {
    const raw = {
      stateVersion: 0,
      islandLevel: 1,
      state: {
        schemaVersion: 1,
        profile: null,
        islandLevel: 1,
        inventory: {},
        structures: [],
        flags: {},
        quests: {
          Q01: { status: "AVAILABLE", objectiveStep: 0, data: {} },
        },
        projectEscrow: {},
        storm: {
          warningStartedAt: null,
          reinforced: [],
          damaged: [],
          started: false,
          activeSeconds: 0,
          lastHeartbeatAt: null,
        },
      },
    };
    const snapshot = parseGameSnapshot(raw);
    const wildlifeUpdate = {
      ...snapshot,
      state: {
        ...snapshot.state,
        wildlifeClock: { attackCooldown: 1, revision: 3 },
      },
    };
    const staleWildlife = {
      ...snapshot,
      state: { ...snapshot.state, flags: { other: true } },
    };
    expect(mergeGameSnapshot(wildlifeUpdate, staleWildlife).state).toMatchObject({
      flags: { other: true },
      wildlifeClock: { attackCooldown: 1, revision: 3 },
    });
    expect(mergeGameSnapshot(wildlifeUpdate, { ...snapshot, stateVersion: -1 })).toBe(wildlifeUpdate);
    expect(mergeGameSnapshot(wildlifeUpdate, { ...snapshot, stateVersion: 1 }).stateVersion).toBe(1);

    expect(snapshot.state.islandLevel).toBe(1);
    expect(snapshot.state.quests.Q01.status).toBe("AVAILABLE");
    expect(snapshot.state.storm.warningStartedAt).toBeNull();
    expect(snapshot.state.position).toBeNull();
    expect(snapshot.state.questItems).toEqual({});
    expect(snapshot.state.vitals).toEqual({ health: 100, stamina: 100, staminaRevision: 0 });
    expect(parseGameSnapshot({
      ...raw, state: { ...raw.state, vitals: { health: 40, stamina: 55 } },
    }).state.vitals).toEqual({ health: 40, stamina: 55, staminaRevision: 0 });
    expect(() => parseGameSnapshot({
      ...raw, state: { ...raw.state, vitals: { health: 101, stamina: 55 } },
    })).toThrow(i18n.t("errors.invalidSnapshot"));
    expect(parseGameSnapshot({
      ...raw, state: { ...raw.state, questItems: { navigation_unit: 1, power_core: 1 } },
    }).state.questItems).toEqual({ navigation_unit: 1, power_core: 1 });
    expect(parseGameSnapshot({
      ...raw, state: { ...raw.state, voyage: { phase: "outbound", x: 1.25, y: 2.5 } },
    }).state.voyage).toEqual({ phase: "outbound", x: 1.25, y: 2.5 });
    expect(() => parseGameSnapshot({
      ...raw, state: { ...raw.state, voyage: { phase: "outbound", x: 6.1, y: 2 } },
    })).toThrow(i18n.t("errors.invalidSnapshot"));
    expect(() => parseGameSnapshot({
      ...raw, state: { ...raw.state, questItems: { power_core: "1" } },
    })).toThrow(i18n.t("errors.invalidSnapshot"));

    const helper = { job: "wood", tool: "stone_axe", nodeId: "tree-1", progressSeconds: 2, status: "blocked" };
    const gardener = { person: "an", plot: "camp", travelSeconds: 0, preparationSeconds: 2, status: "blocked" };
    expect(parseGameSnapshot({ ...raw, state: { ...raw.state, helper, gardener } }).state).toMatchObject({ helper, gardener });
    const withReasons = { helper: { ...helper, blockedReason: "node_regrowing" }, gardener: { ...gardener, blockedReason: "rescue" } };
    expect(parseGameSnapshot({ ...raw, state: { ...raw.state, ...withReasons } }).state).toMatchObject(withReasons);
    expect(parseGameSnapshot({ ...raw, state: { ...raw.state, helper: { ...helper, paused: true } } }).state.helper?.paused).toBe(true);
    expect(() => parseGameSnapshot({ ...raw, state: { ...raw.state, helper: { ...helper, paused: "yes" } } })).toThrow(i18n.t("errors.invalidSnapshot"));
    expect(parseGameSnapshot({ ...raw, state: { ...raw.state, gardener: { ...gardener, paused: true } } }).state.gardener?.paused).toBe(true);
    expect(() => parseGameSnapshot({ ...raw, state: { ...raw.state, gardener: { ...gardener, paused: "yes" } } })).toThrow(i18n.t("errors.invalidSnapshot"));
    expect(() => parseGameSnapshot({ ...raw, state: { ...raw.state, helper: { ...helper, blockedReason: "rescue" } } })).toThrow(i18n.t("errors.invalidSnapshot"));
    expect(() => parseGameSnapshot({ ...raw, state: { ...raw.state, gardener: { ...gardener, blockedReason: "node_regrowing" } } })).toThrow(i18n.t("errors.invalidSnapshot"));
  });

  it("rejects malformed or partial server state instead of hiding the error", () => {
    expect(() => parseGameSnapshot({ stateVersion: 0, state: {} })).toThrow(
      i18n.t("errors.invalidSnapshot"),
    );
  });
});
