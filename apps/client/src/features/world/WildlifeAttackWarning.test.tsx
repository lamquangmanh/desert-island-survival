import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import i18n from "../../i18n";
import { parseGameSnapshot } from "../../shared/api/http";
import { WildlifeAttackWarning } from "./WildlifeAttackWarning";

describe("wildlife attack warning", () => {
  it("announces detection, pursuit and windup, and clears when play is unavailable", async () => {
    const snapshot = parseGameSnapshot({
      stateVersion: 1, islandLevel: 11,
      state: {
        schemaVersion: 1, profile: null, islandLevel: 11, inventory: {},
        structures: [], flags: {}, quests: { Q11: { status: "COMPLETED", objectiveStep: 1, data: {} } },
        projectEscrow: {},
        storm: { warningStartedAt: null, reinforced: [], damaged: [], started: false, activeSeconds: 0, lastHeartbeatAt: null },
      },
    });
    const render = (online = true) => renderToStaticMarkup(<WildlifeAttackWarning snapshot={snapshot} online={online} />);
    const previousLanguage = i18n.language;
    try {
      await i18n.changeLanguage("en");
      expect(render()).toContain('role="alert"');
      expect(render()).not.toContain("Bear is about to strike");
      expect(render()).not.toContain("is-active");
      snapshot.state.wildlife.cave_bear.phase = "warning";
      expect(render()).toContain("The bear has detected you!");
      expect(render()).toContain("is-active");
      expect(render(false)).not.toContain("The bear has detected you!");
      snapshot.state.wildlife.cave_bear.phase = "chase";
      expect(render()).toContain("The bear is pursuing you!");
      snapshot.state.wildlife.cave_bear.phase = "windup";
      expect(render()).toContain("Bear is about to strike");
      expect(render(false)).not.toContain("Bear is about to strike");
      snapshot.state.voyage.phase = "outbound";
      expect(render()).not.toContain("Bear is about to strike");
      snapshot.state.voyage.phase = "idle";
      snapshot.state.incapacitation.recoverAt = 10;
      expect(render()).not.toContain("Bear is about to strike");
      snapshot.state.incapacitation.recoverAt = null;
      snapshot.state.quests.Q11.status = "ACTIVE";
      expect(render()).not.toContain("Bear is about to strike");
      snapshot.state.quests.Q11.status = "COMPLETED";
      await i18n.changeLanguage("vi");
      expect(render()).toContain("Gấu sắp tấn công");
      snapshot.state.wildlife.cave_bear.phase = "chase";
      expect(render()).toContain("Gấu đang truy đuổi");
      expect(render()).not.toContain("Gấu sắp tấn công");
      snapshot.state.wildlife.cave_bear.phase = "warning";
      expect(render()).toContain("Gấu đã phát hiện bạn");
      snapshot.state.wildlife.cave_bear.phase = "return";
      expect(render()).not.toContain("is-active");
      snapshot.state.wildlife.cave_bear.phase = "defeated";
      expect(render()).not.toContain("is-active");
      await i18n.changeLanguage("en");
      snapshot.state.wildlife.boar.phase = "windup";
      expect(render()).toContain("Boar is about to strike");
      await i18n.changeLanguage("vi");
      expect(render()).toContain("Lợn rừng sắp tấn công");
    } finally {
      await i18n.changeLanguage(previousLanguage);
    }
  });
});
