import { useTranslation } from "react-i18next";
import { itemName } from "../../i18n/game-text";
import type { GameSnapshot } from "../../shared/api/http";
import { itemDefinition } from "../../shared/game-data/items";
import type { Point } from "../../shared/game-data/world-layout";
import { sourceHint } from "../gathering/resource-hints";
import {
  formatTime,
  objectiveComplete,
  type QuestView,
} from "./quest-actions";
import "./quests.css";

interface QuestTrackerProps {
  snapshot: GameSnapshot;
  activeQuestId: string | undefined;
  quest: QuestView | undefined;
  expanded: boolean;
  onToggle: () => void;
  missing: Array<{ item: string; missing: number }>;
  position: Point;
  depleted: Set<string>;
}

export function QuestTracker({
  snapshot,
  activeQuestId,
  quest,
  expanded,
  onToggle,
  missing,
  position,
  depleted,
}: QuestTrackerProps) {
  const { t } = useTranslation();
  const objectives = quest?.objectives ?? [];
  const done = objectives.filter((objective) =>
    objectiveComplete(snapshot, objective.flag),
  ).length;
  const next = objectives.find(
    (objective) => !objectiveComplete(snapshot, objective.flag),
  );
  const { storm } = snapshot.state;

  return (
    <aside className={`quest-tracker ${expanded ? "is-expanded" : ""}`}>
      <button
        aria-expanded={expanded}
        className="quest-tracker-header"
        onClick={onToggle}
        type="button"
      >
        <span className="eyebrow">
          {activeQuestId
            ? t("hud.questProgress", {
                quest: activeQuestId,
                done,
                total: objectives.length,
              })
            : t("hud.journey")}
        </span>
        <strong>{quest?.title ?? t("hud.allDone")}</strong>
        <span className="chevron" aria-hidden="true">
          {expanded ? "▴" : "▾"}
        </span>
      </button>
      {quest && (
        <div className="progress-track">
          <span
            style={{
              width: `${objectives.length ? (done / objectives.length) * 100 : 0}%`,
            }}
          />
        </div>
      )}
      {expanded && quest && <p className="quest-summary">{quest.summary}</p>}
      {expanded ? (
        <ul className="objective-list">
          {objectives.map((objective) => {
            const complete = objectiveComplete(snapshot, objective.flag);
            return (
              <li
                className={
                  complete ? "is-complete" : objective === next ? "is-current" : ""
                }
                key={objective.flag}
              >
                <span aria-hidden="true">{complete ? "✓" : "○"}</span>
                {objective.label}
              </li>
            );
          })}
        </ul>
      ) : (
        next && (
          <p className="next-objective">
            <span aria-hidden="true">▸</span> {next.label}
          </p>
        )
      )}
      {missing.length > 0 && (
        <ul className="need-list">
          {missing.slice(0, 3).map(({ item, missing: count }) => (
            <li key={item}>
              <strong>
                {itemDefinition(item).icon} {itemName(item)} ×{count}
              </strong>
              <small>{sourceHint(item, snapshot.state, position, depleted)}</small>
            </li>
          ))}
        </ul>
      )}
      {activeQuestId === "Q05" &&
        storm.warningStartedAt !== null &&
        !storm.started && (
          <p className="storm-timer" role="status">
            {t("hud.stormIn", {
              time: formatTime(Math.max(0, 120 - storm.activeSeconds)),
            })}
          </p>
        )}
    </aside>
  );
}
