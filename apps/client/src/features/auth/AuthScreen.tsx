import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  apiRequest,
  parseAccountResponse,
  type Account,
} from "../../shared/api/http";
import { errorText } from "../../shared/errors/translate-error";
import "../../shared/ui/forms.css";

interface AuthScreenProps {
  onAuthenticated: (account: Account) => Promise<void>;
  onError: (message: string) => void;
}

export function AuthScreen({ onAuthenticated, onError }: AuthScreenProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"register" | "login">("register");
  const [username, setUsername] = useState("");
  const [characterName, setCharacterName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    onError("");
    try {
      const path = mode === "register" ? "/auth/register" : "/auth/login";
      const result = await apiRequest(path, parseAccountResponse, {
        method: "POST",
        body: JSON.stringify(
          mode === "register"
            ? { username, characterName: characterName.trim(), password }
            : { username, password },
        ),
      });
      setPassword("");
      await onAuthenticated(result.account);
    } catch (error: unknown) {
      onError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-page">
      <form
        className="form-panel auth-panel"
        onSubmit={(event) => void submit(event)}
      >
        <span className="eyebrow">{t("auth.eyebrow")}</span>
        <h1>
          {mode === "register" ? t("auth.registerTitle") : t("auth.loginTitle")}
        </h1>
        <p>{t("auth.intro")}</p>
        <label>
          {t("auth.username")}
          <input
            autoComplete="username"
            minLength={3}
            maxLength={24}
            pattern="[A-Za-z0-9_]+"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </label>
        {mode === "register" && (
          <label>
            {t("auth.characterName")}
            <input
              autoComplete="nickname"
              minLength={2}
              maxLength={32}
              required
              value={characterName}
              onChange={(event) => setCharacterName(event.target.value)}
            />
          </label>
        )}
        <label>
          {t("auth.password")} <small>{t("auth.passwordHint")}</small>
          <input
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            minLength={12}
            maxLength={128}
            required
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <button className="primary-button" disabled={busy} type="submit">
          {busy
            ? t("auth.connecting")
            : mode === "register"
              ? t("auth.register")
              : t("auth.login")}
        </button>
        <button
          className="text-button form-switch"
          type="button"
          onClick={() => {
            setMode(mode === "register" ? "login" : "register");
            onError("");
          }}
        >
          {mode === "register" ? t("auth.toLogin") : t("auth.toRegister")}
        </button>
      </form>
    </section>
  );
}
