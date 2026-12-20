import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Socket } from "socket.io-client";
import i18n from "../../i18n";
import { asRecord } from "../../shared/api/http";
import { emitWithAck, type PublicPlayer } from "../../shared/api/realtime";
import { errorText } from "../../shared/errors/translate-error";
import { HarborCanvas } from "./HarborCanvas";
import { parseHarborPosition } from "./harbor-api";
import type { HarborAvatar, HarborPoint } from "./HarborScene";

interface HarborPlayer extends PublicPlayer, HarborAvatar {}

function parsePlayers(value: unknown): HarborPlayer[] {
  if (!Array.isArray(value)) throw new Error(i18n.t("market.invalidPresence"));
  return value.map((entry: unknown) => {
    const player = asRecord(entry);
    if (!player || typeof player.accountId !== "string" ||
        typeof player.username !== "string" || typeof player.characterName !== "string") {
      throw new Error(i18n.t("market.invalidPresence"));
    }
    return { accountId: player.accountId, username: player.username, characterName: player.characterName, ...parseHarborPosition(player) };
  });
}

export function HarborPresence({ socket, accountId, characterName }: {
  socket: Socket | null;
  accountId: string;
  characterName: string;
}) {
  const { t } = useTranslation();
  const [players, setPlayers] = useState<HarborPlayer[]>([]);
  const [self, setSelf] = useState<HarborPoint | null>(null);
  const [status, setStatus] = useState<"connecting" | "ready" | "error">("connecting");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!socket) return;
    let active = true;
    let sequence = 0;
    let connection = 0;
    const latest = new Map<string, HarborPoint>();
    const remember = (id: string, next: HarborPoint) => {
      const previous = latest.get(id);
      if (!previous || next.revision > previous.revision) latest.set(id, next);
      return latest.get(id) ?? next;
    };
    const refresh = () => {
      const request = ++sequence;
      setPlayers([]);
      void emitWithAck<unknown>(socket, "harbor:list", {}).then((result) => {
        const next = parsePlayers(result);
        if (active && request === sequence) {
          setPlayers(next.map((player) => ({ ...player, ...remember(player.accountId, player) })));
          setStatus("ready");
          setError("");
        }
      }).catch((failure: unknown) => {
        if (active && request === sequence) {
          setStatus("error");
          setError(errorText(failure));
        }
      });
    };
    const connect = () => {
      const current = ++connection;
      setStatus("connecting");
      void emitWithAck<unknown>(socket, "harbor:join", {}).then((result) => {
        if (asRecord(result)?.joined !== true) throw new Error(i18n.t("market.invalidPresence"));
        const joined = parseHarborPosition(result);
        if (active && current === connection) {
          setSelf(remember(accountId, joined));
          refresh();
        }
      }).catch((failure: unknown) => {
        if (active && current === connection) {
          setStatus("error");
          setError(errorText(failure));
        }
      });
    };
    const disconnect = () => {
      connection += 1;
      sequence += 1;
      latest.clear();
      setPlayers([]);
      setSelf(null);
      setStatus("connecting");
    };
    const moved = (value: unknown) => {
      try {
        const id = asRecord(value)?.accountId;
        if (typeof id !== "string") throw new Error(i18n.t("market.invalidPresence"));
        const point = remember(id, parseHarborPosition(value));
        if (id === accountId) setSelf((current) =>
          !current || point.revision >= current.revision ? point : current);
        else setPlayers((current) => current.map((player) =>
          player.accountId === id ? { ...player, ...point } : player));
      } catch (failure: unknown) {
        setStatus("error");
        setError(errorText(failure));
      }
    };
    socket.on("connect", connect);
    socket.on("disconnect", disconnect);
    socket.on("harbor:changed", refresh);
    socket.on("harbor:move", moved);
    socket.on("social:update", refresh);
    if (socket.connected) connect();
    return () => {
      active = false;
      sequence += 1;
      socket.off("connect", connect);
      socket.off("disconnect", disconnect);
      socket.off("harbor:changed", refresh);
      socket.off("harbor:move", moved);
      socket.off("social:update", refresh);
      if (socket.connected) socket.emit("harbor:leave", {});
    };
  }, [socket, retry, accountId]);

  return (
    <section aria-label={t("market.presenceTitle")}>
      <h3>{t("market.presenceTitle")}</h3>
      {status === "connecting" && <p role="status">{t("market.presenceConnecting")}</p>}
      {status === "error" && <p role="alert">
        {t("market.presenceError", { error })}{" "}
        <button type="button" onClick={() => setRetry((value) => value + 1)}>{t("market.presenceRetry")}</button>
      </p>}
      {status === "ready" && socket && self && <HarborCanvas
        socket={socket}
        self={self}
        players={players}
        characterName={characterName}
        onPosition={(point) => setSelf((current) =>
          !current || point.revision >= current.revision ? point : current)}
      />}
      {status === "ready" && (players.length === 0
        ? <p>{t("market.presenceEmpty")}</p>
        : <ul>{players.map((player) => <li key={player.accountId}>{player.characterName} (@{player.username})</li>)}</ul>)}
    </section>
  );
}
