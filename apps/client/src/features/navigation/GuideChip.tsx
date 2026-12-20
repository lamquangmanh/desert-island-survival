import { useTranslation } from "react-i18next";
import { itemName, resourceLabel } from "../../i18n/game-text";
import type { ResourceKind } from "../../shared/game-data/world-layout";
import type { GuideInfo } from "../world/IslandScene";
import type { GuideChoice } from "./guide-target";
import "./navigation.css";

interface GuideChipProps {
  target: GuideChoice;
  info: GuideInfo | null;
  trailVisible: boolean;
  /** Sits higher while the key-hint bar is open below it. */
  raised: boolean;
  onTravel: () => void;
  onToggleTrail: () => void;
}

/** Current guide destination with its route distance and auto-travel toggle. */
export function GuideChip({
  target,
  info,
  trailVisible,
  raised,
  onTravel,
  onToggleTrail,
}: GuideChipProps) {
  const { t } = useTranslation();
  const label =
    target.kind === "action"
      ? target.action?.label
      : t("guide.gather", {
          item: itemName(target.item ?? ""),
          resource: resourceLabel(target.resource as ResourceKind),
        });
  const distance = info?.distance;
  const traveling = info?.traveling ?? false;

  return (
    <div className={`guide-chip ${raised ? "is-raised" : ""}`} role="status">
      <span className="guide-icon" aria-hidden="true">
        🧭
      </span>
      <span className="guide-text">
        <small>
          {t("guide.label")} ·{" "}
          {distance === null || distance === undefined
            ? t("guide.noRoute")
            : t("guide.distance", { distance: Math.round(distance) })}
        </small>
        <strong>{label}</strong>
      </span>
      <button
        className={`guide-travel ${traveling ? "is-active" : ""}`}
        disabled={distance === null || distance === undefined}
        onClick={onTravel}
        type="button"
      >
        {traveling ? `■ ${t("guide.stop")}` : `▶ ${t("guide.travel")}`} <kbd>F</kbd>
      </button>
      <button
        aria-label={trailVisible ? t("guide.hideTrail") : t("guide.showTrail")}
        aria-pressed={trailVisible}
        className="guide-trail-toggle"
        onClick={onToggleTrail}
        title={trailVisible ? t("guide.hideTrail") : t("guide.showTrail")}
        type="button"
      >
        {trailVisible ? "◉" : "○"}
      </button>
    </div>
  );
}
