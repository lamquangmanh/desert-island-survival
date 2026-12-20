import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import i18n from "../../i18n";
import { parseGameSnapshot } from "../../shared/api/http";
import { RESOURCE_NODES } from "../../shared/game-data/world-layout";
import { RegionMap } from "./RegionMap";

describe("region discoveries", () => {
  it("shows Duy's assigned resource rather than claiming his current position", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 10,
      state: {
        schemaVersion: 1, profile: { gender: "female", landingRegion: "north" },
        islandLevel: 10, inventory: {}, structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = () => renderToStaticMarkup(
      <RegionMap snapshot={snapshot} position={{ x: 0, z: 0 }} actions={[]} busy={false}
        onAction={() => {}} onQuestAction={() => {}} onClose={() => {}} />,
    );
    const previousLanguage = i18n.language;
    try {
      await i18n.changeLanguage("en");
      expect(render()).not.toContain("this is not his current position");
      const node = RESOURCE_NODES.find((candidate) => candidate.kind === "tree")!;
      snapshot.state.helper = { job: "wood", tool: "stone_axe", nodeId: node.id, progressSeconds: 10, status: "working" };
      expect(render()).toContain(`X ${node.x}, Z ${node.z}; this is not his current position`);
      expect(render()).toContain(`cx="${node.x}" cy="${node.z}" r="3"`);
      snapshot.state.helper.status = "blocked";
      expect(render()).toContain("this is not his current position");
      snapshot.state.helper.paused = true;
      expect(render()).toContain("this is not his current position");
      snapshot.state.helper.nodeId = "unknown-node";
      expect(render()).not.toContain("this is not his current position");
      snapshot.state.helper.nodeId = node.id;
      snapshot.state.helper.status = "finished";
      expect(render()).not.toContain("this is not his current position");
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });

  it("shows the Q16 lead and replaces it with later discoveries", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 15,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 15, inventory: {},
        structures: [], flags: {}, quests: {}, projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = () => renderToStaticMarkup(
      <RegionMap snapshot={snapshot} position={{ x: 0, z: 0 }} actions={[]} busy={false}
        onAction={() => {}} onQuestAction={() => {}} onClose={() => {}} />,
    );
    const previousLanguage = i18n.language;
    try {
      await i18n.changeLanguage("en");
      expect(render()).not.toContain("Central region unexplored");
      snapshot.state.flags.q16_an = true;
      expect(render()).toContain("Mark the flood crossing");
      snapshot.state.flags.q16_mark = true;
      expect(render()).not.toContain("Mark the flood crossing");
      expect(render()).toContain("Central region unexplored");
      expect(render()).toContain("Flood crossing");
      expect(render()).not.toContain("Old mine entrance");
      snapshot.state.flags.q21_marker = true;
      snapshot.state.flags.q23_entrance = true;
      expect(render()).not.toContain("Central region unexplored");
      expect(render()).toContain("Central entrance");
      expect(render()).toContain("Old mine entrance");
      expect(render()).not.toContain("Reef hazard: follow the safe route");
      snapshot.state.flags.q22_prepare = true;
      expect(render()).toContain("Reef hazard: follow the safe route");
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });
});
