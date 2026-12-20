import { Fragment, useState } from "react";
import { useTranslation } from "react-i18next";
import { itemName, placeLabel } from "../../i18n/game-text";
import type { IslandState } from "../../shared/api/http";
import { HELPER_RANGES, isHelperRange, type HelperRange } from "../../shared/game-data/helper-assignments";
import { actionKey, type PlacedAction } from "./placement";
import { requiresChoiceReview } from "./quest-actions";
import "./quests.css";

interface ActionPanelProps {
  actions: PlacedAction[];
  open: boolean;
  busyAction: string | null;
  helperRange: HelperRange;
  state: IslandState;
  onHelperRangeChange: (range: HelperRange) => void;
  onToggle: () => void;
  onRefresh: () => void;
  onRun: (action: PlacedAction) => void;
  /** Far actions start auto-travel to their location instead. */
  onTravel: (action: PlacedAction) => void;
}

const NPC_ACTIONS = new Set([
  "assign_helper", "set_helper_paused", "stop_helper", "collect_helper_output",
  "assign_gardener", "set_gardener_paused", "stop_gardener", "collect_gardener_output",
  "assign_villager", "collect_villager_output",
]);

export function ActionButton({ action, busyAction, onRun, onTravel }: {
  action: PlacedAction;
  busyAction: string | null;
  onRun: (action: PlacedAction) => void;
  onTravel: (action: PlacedAction) => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      className={`action-button ${action.point ? (action.inRange ? "is-near" : "is-far") : ""}`}
      disabled={action.disabled || busyAction !== null}
      onClick={() => action.point !== null && !action.inRange ? onTravel(action) : onRun(action)}
      title={action.point !== null && !action.inRange ? t("hud.travelHint") : undefined}
      type="button"
    >
      <span>{busyAction === action.action ? t("hud.processing") : action.label}</span>
      {action.detail && <small>{action.detail}</small>}
      {action.point && (
        <small className="action-location">
          {action.inRange
            ? t(requiresChoiceReview(action) ? "hud.atChoicePoint" : "hud.atPoint", { place: placeLabel(action.point) })
            : `🧭 ${t("hud.goTo", { place: placeLabel(action.point), distance: Math.round(action.distance ?? 0) })}`}
        </small>
      )}
    </button>
  );
}

export function ActionPanel({
  actions,
  open,
  busyAction,
  helperRange,
  state,
  onHelperRangeChange,
  onToggle,
  onRefresh,
  onRun,
  onTravel,
}: ActionPanelProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<"player" | "npc">("player");
  const enabledCount = actions.filter((action) => !action.disabled).length;
  const showGatherTools = state.flags.ex04_start === true || state.helper !== null;
  const showGardenTool = state.flags.ex05_start === true || state.gardener !== null;
  const tools = [
    ...(showGatherTools ? ["stone_axe", "stone_pickaxe"] : []),
    ...(showGardenTool ? ["garden_hoe"] : []),
  ];

  return (
    <aside
      className={`action-panel ${open ? "" : "is-collapsed"}`}
      aria-label={t("hud.actionsLabel")}
    >
      <div className="action-panel-heading">
        <button
          aria-expanded={open}
          className="action-toggle"
          onClick={onToggle}
          type="button"
        >
          <span className="eyebrow">{t("hud.actions")}</span>
          <span className="badge">{enabledCount}</span>
          <span aria-hidden="true">{open ? "▾" : "▴"}</span>
        </button>
        {open && (
          <button
            aria-label={t("hud.reload")}
            className="refresh-button"
            onClick={onRefresh}
            type="button"
          >
            ↻
          </button>
        )}
      </div>
      {open && (
        <>
          <div className="action-tabs" role="tablist" aria-label={t("hud.actionsLabel")}>
            {(["player", "npc"] as const).map((name) => (
              <button
                aria-controls={`actions-${name}`}
                aria-selected={tab === name}
                className="chip-button"
                id={`actions-tab-${name}`}
                key={name}
                onClick={() => setTab(name)}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  event.stopPropagation();
                  const next = event.key === "Home" ? "player" : event.key === "End" ? "npc" : name === "player" ? "npc" : "player";
                  setTab(next);
                  event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#actions-tab-${next}`)?.focus();
                }}
                role="tab"
                tabIndex={tab === name ? 0 : -1}
                type="button"
              >
                {t(name === "player" ? "hud.playerActions" : "hud.npcActions")}
                {" "}({actions.filter((action) => NPC_ACTIONS.has(action.action) === (name === "npc") && !action.disabled).length})
              </button>
            ))}
          </div>
          {(["player", "npc"] as const).map((name) => {
            const visibleActions = actions.filter((action) => NPC_ACTIONS.has(action.action) === (name === "npc"));
            const firstHelper = visibleActions.findIndex((action) => action.action === "assign_helper");
            return (
          <div className={tab === name ? "action-list" : undefined} role="tabpanel" id={`actions-${name}`} aria-labelledby={`actions-tab-${name}`} hidden={tab !== name} key={name}>
            {name === "npc" && tools.length > 0 && (
              <section className="helper-tools" aria-label={t("exploration.helperTools")}>
                <strong>{t("exploration.helperTools")}</strong>
                <p>{t("exploration.helperToolGuide")}</p>
                {tools.map((tool) => {
                  const person = state.helper?.tool === tool ? "duy"
                    : tool === "garden_hoe" ? state.gardener?.person : undefined;
                  return (
                    <p key={tool}>
                      {itemName(tool)}: {t("exploration.helperToolCounts", {
                        bag: state.inventory[tool] ?? 0,
                        held: state.equipment.hand === tool ? 1 : 0,
                        borrowed: person ? `1 (${t(`voyage.crew.${person}`)})` : "0",
                      })}
                    </p>
                  );
                })}
              </section>
            )}
            {visibleActions.map((action, index) => (
              <Fragment key={actionKey(action)}>
              {index === firstHelper && (
                <label className="helper-range">
                  <span>{t("exploration.helperRange")}</span>
                  <select
                    value={helperRange}
                    disabled={busyAction !== null}
                    onChange={(event) => {
                      if (isHelperRange(event.target.value)) onHelperRangeChange(event.target.value);
                    }}
                    aria-describedby="helper-range-note"
                  >
                    {Object.entries(HELPER_RANGES).map(([range, distance]) => (
                      <option key={range} value={range}>{t("exploration.helperRangeOption", { distance })}</option>
                    ))}
                  </select>
                  <small id="helper-range-note">{t("exploration.helperRangeNote")}</small>
                </label>
              )}
              <ActionButton action={action} busyAction={busyAction} onRun={onRun} onTravel={onTravel} />
              </Fragment>
            ))}
            {visibleActions.length === 0 && <p className="empty-actions">{t(name === "npc" ? "hud.noNpcActions" : "hud.nothingLeft")}</p>}
          </div>
            );
          })}
        </>
      )}
    </aside>
  );
}
