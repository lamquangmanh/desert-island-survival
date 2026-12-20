import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isFlagSet, type GameSnapshot } from "../../shared/api/http";
import { PROTECTED_RECORDS, Q13_JOURNAL } from "../../shared/game-data/chapter-quests";
import { canCraftExtraHelperTool } from "../../shared/game-data/helper-assignments";
import { CARGO_SLOTS } from "../../shared/game-data/voyage";
import {
  INVENTORY_SLOTS,
  RECIPES,
  itemDefinition,
  usedSlots,
  type EquipmentSlot,
} from "../../shared/game-data/items";
import type { GameActionButton } from "../quests/quest-actions";
import { hasItems, materialStatus } from "../quests/quest-actions";
import {
  itemDescription,
  itemName,
  regionName,
  recipeName,
  slotLabel,
} from "../../i18n/game-text";
import "./inventory.css";

interface InventoryPanelProps {
  snapshot: GameSnapshot;
  characterName?: string;
  busy: boolean;
  nearPlanningBoard: boolean;
  nearCampfire: boolean;
  nearFurnace: boolean;
  nearMedicalStation: boolean;
  nearWorkshop: boolean;
  nearWaystation: boolean;
  nearCargo: boolean;
  onAction: (action: GameActionButton) => void;
  onClose: () => void;
}

interface BagSlot {
  item: string;
  amount: number;
}

const CATEGORY_ORDER = ["tool", "equipment", "material", "supply", "quest"];

const EQUIPMENT_LAYOUT: Array<[EquipmentSlot, string]> = [
  ["head", "head"],
  ["back", "back"],
  ["body", "body"],
  ["hand", "hand"],
  ["legs", "legs"],
  ["feet", "feet"],
];

function bagSlots(inventory: Record<string, number>): Array<BagSlot | null> {
  const entries = Object.entries(inventory)
    .filter(([, amount]) => amount > 0)
    .sort(([left], [right]) => {
      const byCategory =
        CATEGORY_ORDER.indexOf(itemDefinition(left).category) -
        CATEGORY_ORDER.indexOf(itemDefinition(right).category);
      return byCategory || itemName(left).localeCompare(itemName(right));
    });
  const slots: Array<BagSlot | null> = [];
  for (const [item, amount] of entries) {
    const stack = itemDefinition(item).stack;
    for (let left = amount; left > 0; left -= stack) {
      slots.push({ item, amount: Math.min(stack, left) });
    }
  }
  while (slots.length < INVENTORY_SLOTS) slots.push(null);
  return slots;
}

export function InventoryPanel({
  snapshot,
  characterName,
  busy,
  nearPlanningBoard,
  nearCampfire,
  nearFurnace,
  nearMedicalStation,
  nearWorkshop,
  nearWaystation,
  nearCargo,
  onAction,
  onClose,
}: InventoryPanelProps) {
  const { t } = useTranslation();
  const { state } = snapshot;
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<"character" | "crafting">("character");
  const slots = bagSlots(state.inventory);
  const selectedItem = selected ? itemDefinition(selected) : null;
  const escrow = Object.values(state.projectEscrow).reduce<Record<string, number>>(
    (total, materials) => {
      for (const [item, amount] of Object.entries(materials)) {
        total[item] = (total[item] ?? 0) + amount;
      }
      return total;
    },
    {},
  );
  const escrowEntries = Object.entries(escrow).filter(([, amount]) => amount > 0);
  const storedItems = Object.entries(state.waystationStorage).filter(([, amount]) => amount > 0);
  const cargoItems = Object.entries(state.cargoStorage).filter(([, amount]) => amount > 0);
  const cargoAtSea = state.voyage.phase === "outbound" || state.voyage.phase === "returning";
  const questItems = Object.entries(state.questItems).filter(([, amount]) => amount > 0);
  const readableRecords = [...Object.entries(Q13_JOURNAL), ...Object.entries(PROTECTED_RECORDS)].filter(([step, item]) =>
    (state.questItems[item] ?? 0) > 0 &&
      (!step.startsWith("q13_page_") || isFlagSet(state, "q13_linh")) &&
      (step !== "q18_record" || isFlagSet(state, "q18_read")),
  );
  if (isFlagSet(state, "q27_record")) readableRecords.push(["q27_record", "final_record"]);
  if ((state.questItems.cave_water_notes ?? 0) > 0) readableRecords.push(["ex07_copy", "cave_water_notes"]);
  if ((state.questItems.water_level_journal ?? 0) > 0) readableRecords.push(["ex10_record", "water_level_journal"]);

  return (
    <section className="inventory-panel" aria-label={t("inventory.label")}>
      <header className="inventory-header">
        <div>
          <span className="eyebrow">{t("inventory.eyebrow")}</span>
          <h2>
            {t("inventory.title", {
              used: usedSlots(state.inventory),
              total: INVENTORY_SLOTS,
            })}
          </h2>
        </div>
        <button
          aria-label={t("inventory.close")}
          className="refresh-button"
          onClick={onClose}
          type="button"
        >
          ×
        </button>
      </header>

      <div className="inventory-tabs" role="tablist" aria-label={t("inventory.label")}>
        {(["character", "crafting"] as const).map((name) => (
          <button
            aria-controls={`inventory-${name}`}
            aria-selected={tab === name}
            autoFocus={name === "character"}
            className="chip-button"
            id={`inventory-tab-${name}`}
            key={name}
            onClick={() => setTab(name)}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              event.stopPropagation();
              const next = event.key === "Home" ? "character" : event.key === "End" ? "crafting" : name === "character" ? "crafting" : "character";
              setTab(next);
              event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#inventory-tab-${next}`)?.focus();
            }}
            role="tab"
            tabIndex={tab === name ? 0 : -1}
            type="button"
          >
            {t(name === "character" ? "inventory.character" : "inventory.crafting")}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="inventory-character" aria-labelledby="inventory-tab-character" hidden={tab !== "character"}>
      <div className="character-info">
        {characterName && <strong>{characterName}</strong>}
        <span>{t("inventory.islandLevel", { level: snapshot.islandLevel })}</span>
        <span>{t("vitals.health")}: {state.vitals.health}/100</span>
        {state.profile && <span>{t(`gender.${state.profile.gender}`)} · {regionName(state.profile.landingRegion)}</span>}
      </div>
      <div className="inventory-body">
        <div className="equipment-figure" aria-label={t("inventory.equipped")}>
          {EQUIPMENT_LAYOUT.map(([slot, area]) => {
            const item = state.equipment[slot] ?? null;
            const definition = item ? itemDefinition(item) : null;
            const name = item ? itemName(item) : slotLabel(slot);
            return (
              <button
                className={`equipment-slot area-${area} ${item ? "is-filled" : ""}`}
                disabled={busy || !item || slot === "back"}
                key={slot}
                onClick={() =>
                  onAction({
                    action: "unequip_item",
                    target: slot,
                    label: t("inventory.unequip", { item: name }),
                  })
                }
                title={
                  item
                    ? slot === "back"
                      ? t("inventory.cannotRemoveBag", { item: name })
                      : t("inventory.clickToRemove", { item: name })
                    : name
                }
                type="button"
              >
                <span className="slot-icon" aria-hidden="true">
                  {definition?.icon ?? ""}
                </span>
                <small>{name}</small>
              </button>
            );
          })}
        </div>

        <div className="bag">
          <div className="bag-grid" role="list">
            {slots.map((slot, index) => {
              const definition = slot ? itemDefinition(slot.item) : null;
              return (
                <button
                  className={`bag-slot ${slot && selected === slot.item ? "is-selected" : ""}`}
                  disabled={!slot}
                  key={slot ? `${slot.item}-${index}` : `empty-${index}`}
                  onClick={() => slot && setSelected(slot.item)}
                  role="listitem"
                  title={slot ? itemName(slot.item) : undefined}
                  type="button"
                >
                  {slot && definition && (
                    <>
                      <span className="slot-icon" aria-hidden="true">
                        {definition.icon}
                      </span>
                      {slot.amount > 1 && <span className="slot-count">{slot.amount}</span>}
                      <span className="sr-only">
                        {itemName(slot.item)} ×{slot.amount}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
          <div className="item-detail">
            {selected && selectedItem && (state.inventory[selected] ?? 0) > 0 ? (
              <>
                <strong>
                  {selectedItem.icon} {itemName(selected)} ×{state.inventory[selected]}
                </strong>
                <p>{itemDescription(selected)}</p>
                {["bandage", "meal", "cooked_fish"].includes(selected) && (
                  <button
                    className="chip-button"
                    disabled={busy || state.vitals.health >= 100}
                    onClick={() => onAction({
                      action: "use_recovery_item",
                      target: selected,
                      label: t("inventory.useRecovery", { item: itemName(selected) }),
                    })}
                    type="button"
                  >
                    {t("inventory.useRecovery", { item: itemName(selected) })}
                  </button>
                )}
                {selectedItem.slot && (
                  <button
                    className="chip-button"
                    disabled={busy}
                    onClick={() =>
                      onAction({
                        action: "equip_item",
                        target: selected,
                        label: t("inventory.equip", { item: itemName(selected) }),
                      })
                    }
                    type="button"
                  >
                    {t("inventory.equipInto", { slot: slotLabel(selectedItem.slot) })}
                  </button>
                )}
                {state.structures.includes("waystation") &&
                  (selectedItem.category === "material" || selectedItem.category === "supply") && (
                    <>
                    <button
                      className="chip-button"
                      disabled={busy || !nearWaystation}
                      onClick={() => onAction({
                        action: "waystation_deposit",
                        target: selected,
                        choice: "one",
                        label: t("inventory.depositItem", { item: itemName(selected) }),
                      })}
                      type="button"
                    >
                      {t("inventory.depositOne")}
                    </button>
                    <button
                      className="chip-button"
                      disabled={busy || !nearWaystation}
                      onClick={() => onAction({
                        action: "waystation_deposit",
                        target: selected,
                        choice: "all",
                        label: t("inventory.depositItem", { item: itemName(selected) }),
                      })}
                      type="button"
                    >
                      {t("inventory.depositAll")}
                    </button>
                    </>
                  )}
                {state.structures.includes("cargo_boat") &&
                  (selectedItem.category === "material" || selectedItem.category === "supply") && (
                    <>
                      {(["one", "all"] as const).map((choice) => (
                        <button className="chip-button" key={choice}
                          disabled={busy || !nearCargo || cargoAtSea}
                          onClick={() => onAction({
                            action: "cargo_deposit", target: selected, choice,
                            label: t("inventory.loadItem", { item: itemName(selected) }),
                          })} type="button">
                          {t(choice === "one" ? "inventory.loadOne" : "inventory.loadAll")}
                        </button>
                      ))}
                    </>
                  )}
              </>
            ) : (
              <p>{t("inventory.selectHint")}</p>
            )}
          </div>
          <details className="quest-records">
            <summary>{t("inventory.healingGuide")}</summary>
            <p>{t(state.vitals.health >= 100 ? "inventory.healingFull" : "inventory.healingInjured", { health: state.vitals.health })}</p>
            <p>{t("inventory.healingItems")}</p>
            <p>{t("inventory.healingRecipes", { fishLevel: RECIPES.cooked_fish.level, mealLevel: RECIPES.meal.level })}</p>
            <p>{t(state.structures.includes("medical_station") ? "inventory.healingStation" : "inventory.healingStationLocked")}</p>
          </details>
          {escrowEntries.length > 0 && (
            <div className="escrow-note">
              <p>{t("inventory.escrow")}{" "}
                {escrowEntries
                  .map(([item, amount]) => `${itemDefinition(item).icon} ${amount}`)
                  .join(" · ")}</p>
              {Object.entries(state.projectEscrow)
                .filter((entry) => Object.values(entry[1]).some((amount) => amount > 0))
                .map(([project]) => (
                  <button
                    className="chip-button"
                    disabled={busy}
                    key={project}
                    onClick={() => onAction({
                      action: "cancel_project_escrow",
                      target: project.toLowerCase(),
                      label: t("inventory.cancelEscrow", { project }),
                    })}
                    type="button"
                  >
                    {t("inventory.cancelEscrow", { project })}
                  </button>
                ))}
            </div>
          )}
          {questItems.length > 0 && (
            <p className="quest-inventory-note">
              {t("inventory.questItems")}{" "}
              {questItems.map(([item, amount]) =>
                `${t(`questItems.${item}`, { defaultValue: item })} ×${amount}`).join(" · ")}
            </p>
          )}
          {(state.questItems.loaned_coat ?? 0) > 0 && (
            <button
              className="chip-button"
              disabled={busy}
              onClick={() => onAction({
                action: "equip_item",
                target: "loaned_coat",
                label: t("inventory.equip", { item: itemName("loaned_coat") }),
              })}
              type="button"
            >
              {t("inventory.equip", { item: itemName("loaned_coat") })}
            </button>
          )}
          {state.equipment.body === "loaned_coat" && typeof state.flags.q19PreviousBody === "string" && (
            <p className="quest-inventory-note">
              {t("plateau.stowed", { item: itemName(state.flags.q19PreviousBody) })}
            </p>
          )}
          {readableRecords.length > 0 && (
            <div className="quest-records">
              <strong>{t("inventory.records")}</strong>
              {readableRecords.map(([, item]) => (
                <details key={item}>
                  <summary>{t(`questItems.${item}`)}</summary>
                  <p>{t(`records.${item}`)}</p>
                  {item === "cave_water_notes" && isFlagSet(state, "ex07_discuss") && (
                    <p>{t("exploration.caveHistoryConversation")}</p>
                  )}
                  {item === "cave_water_notes" && isFlagSet(state, "ex07_discuss_an") && (
                    <p>{t("exploration.caveAnConversation")}</p>
                  )}
                  {item === "water_level_journal" && isFlagSet(state, "ex10_team_west") && (
                    <p>{t("exploration.surveyWestConversation")}</p>
                  )}
                  {item === "water_level_journal" && isFlagSet(state, "ex10_team_east") && (
                    <p>{t("exploration.surveyEastConversation")}</p>
                  )}
                  {item === "water_level_journal" && isFlagSet(state, "ex10_share") && (
                    <p>{t("exploration.journalCommunityResponse")}</p>
                  )}
                </details>
              ))}
            </div>
          )}
        </div>
      </div>

      {state.structures.includes("waystation") && (
        <div className="crafting">
          <h3>{t("inventory.waystation", { used: usedSlots(state.waystationStorage), total: INVENTORY_SLOTS })}</h3>
          <p role="status">{t(nearWaystation ? "inventory.transferReady" : "inventory.waystationDistance")}</p>
          {storedItems.length === 0 ? <p>{t("inventory.waystationEmpty")}</p> : (
            <ul>
              {storedItems.map(([item, amount]) => (
                <li key={item}>
                  <span>{itemDefinition(item).icon} {itemName(item)} ×{amount}</span>
                  <button
                    className="chip-button"
                    disabled={busy || !nearWaystation}
                    onClick={() => onAction({
                      action: "waystation_withdraw",
                      target: item,
                      choice: "one",
                      label: t("inventory.withdrawItem", { item: itemName(item) }),
                    })}
                    type="button"
                  >
                    {t("inventory.withdrawOne")}
                  </button>
                  <button
                    className="chip-button"
                    disabled={busy || !nearWaystation}
                    onClick={() => onAction({
                      action: "waystation_withdraw",
                      target: item,
                      choice: "all",
                      label: t("inventory.withdrawItem", { item: itemName(item) }),
                    })}
                    type="button"
                  >
                    {t("inventory.withdrawAll")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {state.structures.includes("cargo_boat") && (
        <div className="crafting">
          <h3>{t("inventory.cargo", { used: usedSlots(state.cargoStorage), total: CARGO_SLOTS })}</h3>
          {!cargoAtSea && nearCargo && <p role="status">{t("inventory.transferReady")}</p>}
          {cargoAtSea ? <p>{t("inventory.cargoAtSea")}</p> :
            !nearCargo && <p>{t("inventory.cargoDistance")}</p>}
          {cargoItems.length === 0 ? <p>{t("inventory.cargoEmpty")}</p> : (
            <ul>
              {cargoItems.map(([item, amount]) => (
                <li key={item}>
                  <span>{itemDefinition(item).icon} {itemName(item)} ×{amount}</span>
                  {(["one", "all"] as const).map((choice) => (
                    <button className="chip-button" key={choice}
                      disabled={busy || !nearCargo || cargoAtSea}
                      onClick={() => onAction({
                        action: "cargo_withdraw", target: item, choice,
                        label: t("inventory.unloadItem", { item: itemName(item) }),
                      })} type="button">
                      {t(choice === "one" ? "inventory.unloadOne" : "inventory.unloadAll")}
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      </div>
      <div className="crafting recipe-list" role="tabpanel" id="inventory-crafting" aria-labelledby="inventory-tab-crafting" hidden={tab !== "crafting"}>
        <h3>{t("inventory.crafting")}</h3>
        <ul>
          {Object.values(RECIPES).map((recipe) => {
            const locked = snapshot.islandLevel < recipe.level;
            const output = Object.keys(recipe.outputs)[0];
            const definition = itemDefinition(output);
            const owned =
              definition.category === "tool" &&
              !canCraftExtraHelperTool(output, state.flags) &&
              ((state.inventory[output] ?? 0) > 0 ||
                Object.values(state.equipment).includes(output));
            const needsBoard = recipe.station === "planning_board" && !nearPlanningBoard;
            const needsFire = recipe.station === "campfire" && !nearCampfire;
            const needsFurnace = recipe.station === "furnace" &&
              (!nearFurnace || !state.structures.includes("furnace"));
            const needsMedicalStation = recipe.station === "medical_station" &&
              (!nearMedicalStation || !state.structures.includes("medical_station"));
            const needsWorkshop = recipe.station === "workshop" &&
              (!nearWorkshop || !state.structures.includes("workshop"));
            const affordable = hasItems(state.inventory, recipe.inputs);
            return (
              <li key={recipe.id}>
                <span>
                  {definition.icon} {recipeName(recipe.id)}
                  <small>
                    {locked
                      ? t("inventory.unlocksAt", { level: recipe.level })
                      : owned
                        ? t("inventory.owned")
                        : `${materialStatus(state.inventory, recipe.inputs)}${recipe.station === "planning_board" ? t("inventory.atPlanningBoard") : recipe.station === "campfire" ? t("inventory.atCampfire") : recipe.station === "furnace" ? t("inventory.atFurnace") : recipe.station === "medical_station" ? t("inventory.atMedicalStation") : recipe.station === "workshop" ? t("inventory.atWorkshop") : ""}`}
                  </small>
                </span>
                <button
                  className="chip-button"
                  disabled={busy || locked || owned || needsBoard || needsFire || needsFurnace || needsMedicalStation || needsWorkshop || !affordable}
                  onClick={() =>
                    onAction({
                      action: "craft_item",
                      target: recipe.id,
                      label: recipeName(recipe.id),
                    })
                  }
                  type="button"
                >
                  {t("inventory.craft")}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
