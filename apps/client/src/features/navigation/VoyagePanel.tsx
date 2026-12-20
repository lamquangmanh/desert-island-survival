import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { IslandState } from "../../shared/api/http";
import {
  VOYAGE_DESTINATION,
  VOYAGE_HARBOR,
  VOYAGE_HEIGHT,
  VOYAGE_PIRATE,
  VOYAGE_WIDTH,
  voyageHazard,
  type VoyageSteering,
} from "../../shared/game-data/voyage";
import "./voyage.css";
import type { VoyageSceneController } from "./VoyageScene";

interface VoyagePanelProps {
  voyage: IslandState["voyage"];
  busy: boolean;
  error: string;
  speed: number;
  lateral: number;
  heading: number;
  collision?: string;
  onMove: (move: VoyageSteering, retryAfterConflict: boolean) => Promise<void>;
  onPhysics: (input: string) => Promise<void>;
  onDock: () => void;
  onHide: () => void;
}

export function VoyagePanel({ voyage, busy, error, speed, lateral, heading, collision, onMove, onPhysics, onDock, onHide }: VoyagePanelProps) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const controller = useRef<VoyageSceneController | null>(null);
  const position = useRef({ x: voyage.x, y: voyage.y });
  const [sceneError, setSceneError] = useState(false);
  const [physicsMode, setPhysicsMode] = useState(speed !== 0 || lateral !== 0);
  const keys = useRef(new Set<string>());
  const movement = useRef({ busy, onMove, onPhysics, physicsMode, speed, lateral, sending: false });
  useEffect(() => {
    movement.current.busy = busy;
    movement.current.onMove = onMove;
    movement.current.onPhysics = onPhysics;
    movement.current.physicsMode = physicsMode;
    movement.current.speed = speed;
    movement.current.lateral = lateral;
  }, [busy, onMove, onPhysics, physicsMode, speed, lateral]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const direction = (code: string) => ({
      KeyW: "north", ArrowUp: "north", KeyS: "south", ArrowDown: "south",
      KeyA: "west", ArrowLeft: "west", KeyD: "east", ArrowRight: "east",
    })[code];
    const down = (event: KeyboardEvent) => {
      const key = direction(event.code);
      if (!key && !(movement.current.physicsMode && ["Space", "ShiftLeft", "ShiftRight"].includes(event.code))) return;
      event.preventDefault();
      event.stopPropagation();
      keys.current.add(event.code);
    };
    const up = (event: KeyboardEvent) => {
      const key = direction(event.code);
      if (key || ["Space", "ShiftLeft", "ShiftRight"].includes(event.code)) keys.current.delete(event.code);
    };
    const clear = () => keys.current.clear();
    element.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    element.addEventListener("blur", clear);
    window.addEventListener("blur", clear);
    const timer = window.setInterval(() => {
      const x = Number(keys.current.has("KeyD") || keys.current.has("ArrowRight")) -
        Number(keys.current.has("KeyA") || keys.current.has("ArrowLeft"));
      const y = Number(keys.current.has("KeyS") || keys.current.has("ArrowDown")) -
        Number(keys.current.has("KeyW") || keys.current.has("ArrowUp"));
      if (movement.current.busy || movement.current.sending) return;
      if (movement.current.physicsMode) {
        const brake = keys.current.has("Space");
        const boost = keys.current.has("ShiftLeft") || keys.current.has("ShiftRight");
        if (!x && !y && !brake && !boost && movement.current.speed === 0 && movement.current.lateral === 0) return;
        const input = `${-y},${x},${Number(boost)},${Number(brake)}`;
        movement.current.sending = true;
        void movement.current.onPhysics(input).finally(() => { movement.current.sending = false; });
        return;
      }
      if (!x && !y) return;
      const move: VoyageSteering = y < 0
        ? x < 0 ? "northwest" : x > 0 ? "northeast" : "north"
        : y > 0
          ? x < 0 ? "southwest" : x > 0 ? "southeast" : "south"
          : x < 0 ? "west" : "east";
      movement.current.sending = true;
      void movement.current.onMove(move, false).finally(() => { movement.current.sending = false; });
    }, 250);
    return () => {
      window.clearInterval(timer);
      element.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      element.removeEventListener("blur", clear);
      window.removeEventListener("blur", clear);
      clear();
    };
  }, []);

  useEffect(() => {
    if (sceneError) keys.current.clear();
  }, [sceneError]);

  useEffect(() => {
    position.current = { x: voyage.x, y: voyage.y };
    controller.current?.setPosition(position.current);
  }, [voyage.x, voyage.y]);

  useEffect(() => {
    if (physicsMode) controller.current?.setHeading(heading);
  }, [physicsMode, heading, voyage.x, voyage.y]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let active = true;
    const cancellation = new AbortController();
    void import("./VoyageScene").then(({ createVoyageScene }) =>
      createVoyageScene(element, position.current, () => {
        if (active) setSceneError(true);
      }, cancellation.signal),
    ).then((created) => {
      if (!active) {
        created.dispose();
        return;
      }
      controller.current = created;
      created.setPosition(position.current);
    }).catch((failure: unknown) => {
      if (active) {
        console.error("Voyage scene initialization failed.", failure);
        setSceneError(true);
      }
    });
    return () => {
      active = false;
      cancellation.abort();
      controller.current?.dispose();
      controller.current = null;
    };
  }, []);

  return (
    <section className="voyage-panel" aria-label={t("voyage.title")}>
      <header>
        <h2>{t("voyage.title")}</h2>
        <button type="button" onClick={onHide}>{t("voyage.hide")}</button>
      </header>
      <p role="status">
        {t(voyage.phase === "outbound" ? "voyage.outbound" : "voyage.returning")}
      </p>
      <button type="button" disabled={busy || (physicsMode && (speed !== 0 || lateral !== 0)) || (sceneError && !physicsMode)}
        onClick={() => { keys.current.clear(); setPhysicsMode((value) => !value); }}>
        {t(physicsMode ? "voyage.useDirectional" : "voyage.usePhysics")}
      </button>
      <p>{t(physicsMode ? "voyage.physicsInstructions" : "voyage.instructions")}</p>
      {physicsMode && <p role="status">{t("voyage.speed", { speed: speed.toFixed(2) })}</p>}
      {physicsMode && lateral !== 0 && <p role="status">{t("voyage.lateralSpeed", { speed: lateral.toFixed(2) })}</p>}
      {physicsMode && collision && <p role="alert">{t("voyage.collision", { hazard: t(`voyage.${collision}`) })}</p>}
      <p role="status">{t("voyage.routeHint", {
        dx: Math.abs(VOYAGE_DESTINATION.x - voyage.x),
        dy: Math.abs(VOYAGE_DESTINATION.y - voyage.y),
      })}</p>
      {error && <p>{error}</p>}
      {sceneError && <p role="alert">{t("voyage.sceneError")}</p>}
      <canvas ref={canvas} className="voyage-scene" hidden={sceneError} tabIndex={0} aria-label={t("voyage.controlsLabel")} />
      <div className="voyage-grid" role="grid" aria-label={t("voyage.map")}>
        {Array.from({ length: VOYAGE_HEIGHT }, (_, y) => (
          <div className="voyage-row" role="row" key={y}>
            {Array.from({ length: VOYAGE_WIDTH }, (_, x) => {
              const boat = Math.round(voyage.x) === x && Math.round(voyage.y) === y;
              const hazard = voyageHazard(x, y);
              const harbor = VOYAGE_HARBOR.x === x && VOYAGE_HARBOR.y === y;
              const destination = VOYAGE_DESTINATION.x === x && VOYAGE_DESTINATION.y === y;
              const kind = boat ? "boat" : hazard ?? (harbor ? "harbor" : destination ? "destination" : "water");
              return (
                <span className="voyage-cell" role="gridcell" key={x}
                  aria-label={t(`voyage.${kind}`)}>
                  {boat ? "⛵" : hazard === "pirate" ? "🏴‍☠️" : hazard === "reef" ? "🪨" : harbor ? "⚓" : destination ? "🏝️" : "·"}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p>{t("voyage.legend", { x: VOYAGE_PIRATE.x + 1, y: VOYAGE_PIRATE.y + 1 })}</p>
      {voyage.phase === "outbound" && <>
        <p>{t("voyage.dockHint")}</p>
        <button type="button" disabled={busy || Math.hypot(voyage.x - VOYAGE_HARBOR.x, voyage.y - VOYAGE_HARBOR.y) > 0.26}
          onClick={onDock}>{t("voyage.dock")}</button>
      </>}
      {!physicsMode && <div className="voyage-controls">
        {(["north", "west", "south", "east"] as const).map((move) => (
          <button type="button" key={move} disabled={busy} onClick={() => void onMove(move, true)}>
            {t(`voyage.${move}`)}
          </button>
        ))}
      </div>}
    </section>
  );
}
