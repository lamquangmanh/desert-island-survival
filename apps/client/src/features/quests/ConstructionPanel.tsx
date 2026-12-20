import { useTranslation } from "react-i18next";
import { ActionButton } from "./ActionPanel";
import { actionKey, type PlacedAction } from "./placement";
import { isConstructionAction } from "./quest-actions";

export function ConstructionPanel({ actions, busyAction, onRun, onTravel, onClose }: {
  actions: PlacedAction[];
  busyAction: string | null;
  onRun: (action: PlacedAction) => void;
  onTravel: (action: PlacedAction) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const available = actions.filter(isConstructionAction);
  return (
    <section className="inventory-panel" aria-label={t("construction.title")}>
      <header className="inventory-header">
        <h2>{t("construction.title")}</h2>
        <button aria-label={t("construction.close")} autoFocus className="refresh-button" onClick={onClose} type="button">×</button>
      </header>
      <p className="empty-actions">{t("construction.help")}</p>
      {available.length ? (
        <div className="action-list">
          {available.map((action) => (
            <ActionButton key={actionKey(action)} action={action} busyAction={busyAction} onRun={onRun} onTravel={onTravel} />
          ))}
        </div>
      ) : <p className="empty-actions">{t("construction.empty")}</p>}
    </section>
  );
}
