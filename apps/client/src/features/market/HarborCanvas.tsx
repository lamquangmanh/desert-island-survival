import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Socket } from "socket.io-client";
import i18n from "../../i18n";
import { ApiError, asRecord, readErrorCode } from "../../shared/api/http";
import { emitWithAck } from "../../shared/api/realtime";
import { errorText } from "../../shared/errors/translate-error";
import { parseHarborPosition } from "./harbor-api";
import { createHarborMovementQueue } from "./harbor-movement";
import type { HarborAvatar, HarborPoint, HarborSceneController } from "./HarborScene";

interface Props {
  socket: Socket;
  self: HarborPoint;
  players: HarborAvatar[];
  characterName: string;
  onPosition: (position: HarborPoint) => void;
}

export function HarborCanvas({ socket, self, players, characterName, onPosition }: Props) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const controller = useRef<HarborSceneController | null>(null);
  const current = useRef({ self, players, onPosition });
  const [sceneError, setSceneError] = useState(false);
  const [moveError, setMoveError] = useState("");

  useEffect(() => {
    current.current = { self, players, onPosition };
    controller.current?.setSelf(self);
    controller.current?.setPlayers(players);
  }, [self, players, onPosition]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let active = true;
    const queue = createHarborMovementQueue(async (destination) => {
      const response = await emitWithAck<unknown>(socket, "harbor:move", destination);
      if (!active) return;
      const result = asRecord(response);
      const point = parseHarborPosition(response);
      if (!result || typeof result.accepted !== "boolean") {
        throw new Error(i18n.t("market.invalidPresence"));
      }
      if (point.revision >= current.current.self.revision) current.current.self = point;
      if (!result.accepted) {
        const code = readErrorCode(result.reason);
        if (!code) throw new Error(i18n.t("market.invalidPresence"));
        current.current.onPosition(point);
        throw new ApiError(i18n.t("market.moveRejected"), 0, code);
      }
      current.current.onPosition(point);
    }, (failure) => {
      controller.current?.setSelf(current.current.self, true);
      setMoveError(errorText(failure));
    });

    void import("./HarborScene").then(({ createHarborScene }) => {
      if (!active) return;
      const scene = createHarborScene(element, current.current.self, characterName, (destination) => {
        setMoveError("");
        queue.move(destination);
      }, () => setSceneError(true));
      controller.current = scene;
      scene.setPlayers(current.current.players);
    }).catch((failure: unknown) => {
      if (active) {
        console.error("Harbor scene initialization failed.", failure);
        setSceneError(true);
      }
    });
    return () => {
      active = false;
      queue.stop();
      controller.current?.dispose();
      controller.current = null;
    };
  }, [socket, characterName]);

  return <>
    <p>{t("market.harborControls")}</p>
    {sceneError && <p role="alert">{t("market.harborSceneError")}</p>}
    {moveError && <p role="alert">{t("market.harborMoveError", { error: moveError })}</p>}
    <canvas ref={canvas} className="harbor-scene" hidden={sceneError}
      tabIndex={0} aria-label={t("market.harborCanvas")} />
  </>;
}
