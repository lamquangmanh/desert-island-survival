import { useTranslation } from "react-i18next";
import type { GameSnapshot } from "../../shared/api/http";

export function WildlifeAttackWarning({ snapshot, online }: { snapshot: GameSnapshot; online: boolean }) {
  const { t } = useTranslation();
  const { state } = snapshot;
  const threats = [state.wildlife.boar, state.wildlife.cave_bear];
  const threatened = threats.find((animal) =>
    ["warning", "chase", "windup"].includes(animal.phase),
  );
  const phase = threatened?.phase;
  const animal = threatened === state.wildlife.boar ? "boar" : "bear";
  const active = online &&
    state.quests.Q11?.status === "COMPLETED" &&
    state.voyage.phase !== "outbound" && state.voyage.phase !== "returning" &&
    state.incapacitation.recoverAt === null &&
    threatened !== undefined;
  return (
    <div className={`wildlife-alert${active ? " is-active" : ""}`} role="alert" aria-atomic="true">
      {active ? t(
        animal === "boar"
          ? phase === "windup" ? "exploration.boarAttackWarning"
            : phase === "chase" ? "exploration.boarChaseWarning"
              : "exploration.boarDetectionWarning"
          : phase === "windup" ? "exploration.bearAttackWarning"
            : phase === "chase" ? "exploration.bearChaseWarning"
              : "exploration.bearDetectionWarning",
      ) : null}
    </div>
  );
}
