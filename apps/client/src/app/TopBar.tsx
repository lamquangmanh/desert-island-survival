import { useTranslation } from "react-i18next";
import { LANGUAGES } from "../i18n";
import type { Account } from "../shared/api/http";
import type { RealtimeStatus } from "../shared/api/useRealtimeSocket";

export type ApiStatus = "checking" | "ready" | "noDatabase" | "down";

const STATUS_KEYS: Record<ApiStatus, string> = {
  checking: "status.checkingApi",
  ready: "status.apiReady",
  noDatabase: "status.apiNoDatabase",
  down: "status.apiDown",
};

interface TopBarProps {
  account: Account | null;
  islandLevel: number | null;
  apiStatus: ApiStatus;
  realtimeStatus: RealtimeStatus;
  loggingOut: boolean;
  logoutDisabled: boolean;
  onLogout: () => void;
}

export function TopBar({
  account,
  islandLevel,
  apiStatus,
  realtimeStatus,
  loggingOut,
  logoutDisabled,
  onLogout,
}: TopBarProps) {
  const { t, i18n } = useTranslation();

  return (
    <header className="topbar">
      <a className="brand" href="/" aria-label={t("app.homeLink")}>
        <span className="brand-mark" aria-hidden="true">
          DS
        </span>
        <span>
          <strong>{t("app.brand")}</strong>
          <small>{t("app.tagline")}</small>
        </span>
      </a>
      <div className="topbar-meta">
        <span className="level-chip">
          {islandLevel !== null
            ? t("app.levelChip", { level: islandLevel })
            : t("app.mvpChip")}
        </span>
        <span className="connection-status">
          <span className={`status-dot ${apiStatus === "ready" ? "is-live" : ""}`} />
          <span className="connection-labels">
            <span>{t(STATUS_KEYS[apiStatus])}</span>
            {account && <span role="status">{t(`status.realtime.${realtimeStatus}`)}</span>}
          </span>
        </span>
        <label className="language-select">
          <span className="sr-only">{t("language.label")}</span>
          <select
            aria-label={t("language.label")}
            value={i18n.resolvedLanguage ?? i18n.language}
            onChange={(event) => void i18n.changeLanguage(event.target.value)}
          >
            {LANGUAGES.map((option) => (
              <option key={option.code} value={option.code}>
                {option.resource.language.name}
              </option>
            ))}
          </select>
        </label>
        {account && (
          <button
            className="text-button"
            type="button"
            disabled={logoutDisabled}
            onClick={onLogout}
          >
            {loggingOut
              ? t("app.loggingOut")
              : t("app.logout", { username: account.username })}
          </button>
        )}
      </div>
    </header>
  );
}
