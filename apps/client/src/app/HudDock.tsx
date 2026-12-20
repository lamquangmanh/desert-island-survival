import { useTranslation } from "react-i18next";
import { itemName, regionName } from "../i18n/game-text";
import type { LandingRegion } from "../shared/api/http";
import { itemDefinition } from "../shared/game-data/items";

interface HudDockProps {
  region: LandingRegion;
  handItem: string | null;
  atSea: boolean;
  inventoryOpen: boolean;
  constructionOpen: boolean;
  namesVisible: boolean;
  mapAvailable: boolean;
  mapOpen: boolean;
  marketAvailable: boolean;
  marketOpen: boolean;
  onCycleTool: () => void;
  onToggleInventory: () => void;
  onToggleConstruction: () => void;
  onToggleNames: () => void;
  onToggleMap: () => void;
  onToggleMarket: () => void;
}

export function HudDock({
  region,
  handItem,
  atSea,
  inventoryOpen,
  constructionOpen,
  namesVisible,
  mapAvailable,
  mapOpen,
  marketAvailable,
  marketOpen,
  onCycleTool,
  onToggleInventory,
  onToggleConstruction,
  onToggleNames,
  onToggleMap,
  onToggleMarket,
}: HudDockProps) {
  const { t } = useTranslation();
  return (
    <div className="hud-dock">
      <span className="dock-chip" title={t("hud.regionChip")}>
        <span className="status-dot is-live" />
        {regionName(region)}
      </span>
      <button
        className="dock-chip"
        onClick={onCycleTool}
        disabled={atSea}
        title={t("hud.switchTool")}
        type="button"
      >
        {handItem ? itemDefinition(handItem).icon : "✋"}{" "}
        {handItem ? itemName(handItem) : t("hud.emptyHand")}
        <kbd>Q</kbd>
      </button>
      <button
        className={`dock-button ${inventoryOpen ? "is-active" : ""}`}
        onClick={onToggleInventory}
        title={t("hud.backpackTitle")}
        type="button"
      >
        🎒 {t("hud.backpack")} <kbd>Tab</kbd>
      </button>
      {!atSea && (
        <button className={`dock-button ${constructionOpen ? "is-active" : ""}`}
          onClick={onToggleConstruction} type="button">
          🏗 {t("construction.title")} <kbd>B</kbd>
        </button>
      )}
      {!atSea && (
        <button aria-pressed={namesVisible} className={`dock-button ${namesVisible ? "is-active" : ""}`}
          onClick={onToggleNames} type="button" title={t("worldNames.toggle")}>
          🏷 {t("worldNames.title")} <kbd>N</kbd>
        </button>
      )}
      {mapAvailable && !atSea && (
        <button
          className={`dock-button ${mapOpen ? "is-active" : ""}`}
          onClick={onToggleMap}
          type="button"
        >
          🗺 {t("map.title")} <kbd>M</kbd>
        </button>
      )}
      {marketAvailable && (
        <button className={`dock-button ${marketOpen ? "is-active" : ""}`}
          onClick={onToggleMarket} type="button">
          ⚓ {t("market.title")}
        </button>
      )}
    </div>
  );
}
