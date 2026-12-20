import { useTranslation } from "react-i18next";

const KEYS: Array<[string, string]> = [
  ["WASD", "controls.move"],
  ["Shift", "controls.run"],
  ["E", "controls.interact"],
  ["Q", "controls.tool"],
  ["F", "controls.travel"],
  ["G", "controls.guide"],
  ["Tab", "controls.backpack"],
  ["B", "controls.construction"],
  ["N", "controls.names"],
  ["J", "controls.quests"],
  ["H", "controls.hide"],
];

export function ControlHints({
  open,
  onToggle,
  atSea,
}: {
  open: boolean;
  onToggle: (open: boolean) => void;
  atSea: boolean;
}) {
  const { t } = useTranslation();
  if (!open) {
    return (
      <button
        aria-label={t("hud.showHelp")}
        className="help-toggle"
        onClick={() => onToggle(true)}
        type="button"
      >
        ?
      </button>
    );
  }
  return (
    <button
      className="control-hint"
      onClick={() => onToggle(false)}
      title={t("hud.hideHelp")}
      type="button"
    >
      {(atSea ? [["WASD / ↑↓←→", "controls.sail"], ...KEYS.filter(([key]) => ["Tab", "J", "H"].includes(key))] : KEYS).map(([key, label]) => (
        <span key={key}>
          <kbd>{key}</kbd> {t(label)}
        </span>
      ))}
    </button>
  );
}
