import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import "./App.css";
import {
  apiRequest,
  ApiError,
  asRecord,
  mergeGameSnapshot,
  parseAccountResponse,
  parseGameSnapshot,
  type Account,
  type CharacterGender,
  type GameSnapshot,
  type LandingRegion,
} from "../shared/api/http";
import { emitWithAck, type MoveResult } from "../shared/api/realtime";
import { useRealtimeSocket } from "../shared/api/useRealtimeSocket";
import { errorText, translateErrorCode } from "../shared/errors/translate-error";
import { usePersistentFlag } from "../shared/hooks/usePersistentFlag";
import { itemDefinition } from "../shared/game-data/items";
import { DEFAULT_HELPER_RANGE, type HelperRange } from "../shared/game-data/helper-assignments";
import type { VoyageSteering } from "../shared/game-data/voyage";
import {
  LANDING_POSITIONS,
  RESOURCE_KINDS,
  campSitePosition,
  distance,
  getInteractionPoint,
  isRegion,
  type Point,
  type ResourceNode,
} from "../shared/game-data/world-layout";
import i18n from "../i18n";
import { itemName, resourceVerb } from "../i18n/game-text";
import { AuthScreen } from "../features/auth/AuthScreen";
import { CharacterSetup } from "../features/character/CharacterSetup";
import {
  channelDuration,
  isCraftChannel,
  nextTool,
  type GatherChannel,
} from "../features/gathering/channel";
import { InteractionPrompt } from "../features/gathering/InteractionPrompt";
import { depletedNodeIds, nodeForInteraction } from "../features/gathering/resource-hints";
import { InventoryPanel } from "../features/inventory/InventoryPanel";
import { ConstructionPanel } from "../features/quests/ConstructionPanel";
import { MarketPanel } from "../features/market/MarketPanel";
import { GuideChip } from "../features/navigation/GuideChip";
import { RegionMap } from "../features/navigation/RegionMap";
import { VoyagePanel } from "../features/navigation/VoyagePanel";
import { actionKey, pickGuideTarget } from "../features/navigation/guide-target";
import { PerfOverlay } from "../features/perf/PerfOverlay";
import { ActionPanel } from "../features/quests/ActionPanel";
import { placeActions, type PlacedAction } from "../features/quests/placement";
import {
  findActiveQuest,
  getAvailableActions,
  getQuest,
  missingMaterials,
  requiresChoiceReview,
  type GameActionButton,
} from "../features/quests/quest-actions";
import { QuestTracker } from "../features/quests/QuestTracker";
import { SocialPanel } from "../features/social/SocialPanel";
import type {
  GuideInfo,
  IslandSceneController,
  PerfStats,
  SceneMarker,
} from "../features/world/IslandScene";
import { deriveSceneWorld, markerTone } from "../features/world/scene-world";
import { WildlifeAttackWarning } from "../features/world/WildlifeAttackWarning";
import {
  canRetryWithContext,
  canRetryOutputOrRecovery,
  canRetryVoyageMove,
  isContextRetryAction,
  isOutputOrRecoveryAction,
} from "./conflict-retry";
import { ControlHints } from "./ControlHints";
import { HudDock } from "./HudDock";
import { TopBar, type ApiStatus } from "./TopBar";

type SceneStatus = { kind: "loading" } | { kind: "error"; detail: string } | null;

function App() {
  const { t, i18n: i18nInstance } = useTranslation();
  const language = i18nInstance.resolvedLanguage ?? i18nInstance.language;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nameLayerRef = useRef<HTMLDivElement>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [session, setSession] = useState(0);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [liveStamina, setLiveStamina] = useState<{ value: number; revision: number } | null>(null);
  const liveStaminaRef = useRef<{ value: number; revision: number } | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [sceneStatus, setSceneStatus] = useState<SceneStatus>({
    kind: "loading",
  });
  const [sceneMessage, setSceneMessage] = useState("");
  const [playerPosition, setPlayerPosition] = useState<Point | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [surveyReady, setSurveyReady] = useState(false);
  const [perfVisible, setPerfVisible] = useState(
    () => new URLSearchParams(window.location.search).has("perf"),
  );
  const [channel, setChannel] = useState<GatherChannel | null>(null);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [constructionOpen, setConstructionOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [marketOpen, setMarketOpen] = useState(false);
  const [voyageOpen, setVoyageOpen] = useState(true);
  const [questExpanded, setQuestExpanded] = usePersistentFlag(
    "hud.questExpanded",
    false,
  );
  const [actionsOpen, setActionsOpen] = usePersistentFlag(
    "hud.actionsOpen",
    true,
  );
  const [helperRange, setHelperRange] = useState<HelperRange>(DEFAULT_HELPER_RANGE);
  const [helpOpen, setHelpOpen] = usePersistentFlag("hud.helpOpen", true);
  const [trailVisible, setTrailVisible] = usePersistentFlag("hud.guideTrail", true);
  const [namesVisible, setNamesVisible] = usePersistentFlag("hud.namesVisible", true);
  const [trackedKey, setTrackedKey] = useState<string | null>(null);
  const [guideInfo, setGuideInfo] = useState<GuideInfo | null>(null);
  const pendingTravelRef = useRef(false);
  const controllerRef = useRef<IslandSceneController | null>(null);
  const snapshotRef = useRef<GameSnapshot | null>(null);
  const recoveringRef = useRef(false);
  const interactRef = useRef<() => void>(() => undefined);
  const sailRef = useRef<(direction: VoyageSteering) => Promise<void>>(async () => undefined);
  const hotkeyRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  const channelRef = useRef<GatherChannel | null>(null);
  const actionsRef = useRef<PlacedAction[]>([]);
  const worldDebugRef = useRef<unknown>(null);
  const sessionRef = useRef(0);
  const accountId = account?.id;
  const profileGender = snapshot?.state.profile?.gender;
  const profileLandingRegion = snapshot?.state.profile?.landingRegion;
  const hasProfile = Boolean(snapshot?.state.profile);

  async function loadSnapshot(requestSession: number): Promise<GameSnapshot | undefined> {
    if (requestSession !== sessionRef.current) return;
    const next = await apiRequest("/game/state", parseGameSnapshot);
    if (requestSession === sessionRef.current) {
      setSnapshot((current) => mergeGameSnapshot(current, next));
      return next;
    }
  }

  useEffect(() => {
    let cancelled = false;
    void apiRequest("/health", (value) => {
      const health = asRecord(value);
      const database = asRecord(health?.database);
      if (health?.status !== "ok" || typeof database?.status !== "string") {
        throw new Error(i18n.t("errors.invalidHealth"));
      }
      return { databaseStatus: database.status };
    })
      .then(({ databaseStatus }) => {
        if (!cancelled) {
          setApiStatus(databaseStatus === "ready" ? "ready" : "noDatabase");
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setApiStatus("down");
        setErrorMessage(errorText(error));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const requestSession = sessionRef.current;
    void (async () => {
      try {
        const result = await apiRequest("/auth/me", parseAccountResponse);
        if (cancelled || requestSession !== sessionRef.current) return;
        setAccount(result.account);
        const state = await apiRequest("/game/state", parseGameSnapshot);
        if (!cancelled && requestSession === sessionRef.current) {
          setSnapshot((current) => mergeGameSnapshot(current, state));
        }
      } catch (error: unknown) {
        if (cancelled || requestSession !== sessionRef.current) return;
        if (!(error instanceof ApiError && error.status === 401)) {
          setErrorMessage(errorText(error));
        }
      } finally {
        if (!cancelled && requestSession === sessionRef.current) setInitializing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    if (!snapshot) {
      recoveringRef.current = false;
      return;
    }
    const recovering = snapshot.state.incapacitation.recoverAt !== null;
    if (recoveringRef.current && !recovering && snapshot.state.position) {
      controllerRef.current?.setPosition(snapshot.state.position);
      setPlayerPosition(snapshot.state.position);
    }
    recoveringRef.current = recovering;
  }, [snapshot]);

  function applyStamina(value: number, revision: number): void {
    if (liveStaminaRef.current && revision < liveStaminaRef.current.revision) return;
    const next = { value, revision };
    liveStaminaRef.current = next;
    setLiveStamina(next);
    controllerRef.current?.setStamina(value);
  }

  useEffect(() => {
    if (snapshot) applyStamina(snapshot.state.vitals.stamina, snapshot.state.vitals.staminaRevision);
  }, [snapshot]);

  const {
    socket,
    socketRef,
    status: realtimeStatus,
  } = useRealtimeSocket(accountId);

  useEffect(() => {
    if (!socket || !accountId) return;
    let cancelled = false;
    const onGameState = (payload: unknown) => {
      if (cancelled || session !== sessionRef.current) return;
      try {
        const next = parseGameSnapshot(payload);
        setSnapshot((current) =>
          current && current.stateVersion >= next.stateVersion
            ? current
            : mergeGameSnapshot(current, next),
        );
      } catch (error: unknown) {
        setErrorMessage(errorText(error));
      }
    };
    socket.on("game:state", onGameState);
    return () => {
      cancelled = true;
      socket.off("game:state", onGameState);
    };
  }, [socket, accountId, session]);

  useEffect(() => {
    if (!socket || !accountId || !hasProfile) return;
    let connectedBefore = false;
    let cancelled = false;
    const onConnect = () => {
      if (!connectedBefore) {
        connectedBefore = true;
        return;
      }
      void apiRequest("/game/state", parseGameSnapshot)
        .then((next) => {
          if (!cancelled) setSnapshot((current) => mergeGameSnapshot(current, next));
        })
        .catch((error: unknown) => {
          if (!cancelled) setErrorMessage(errorText(error));
        });
    };
    socket.on("connect", onConnect);
    if (socket.connected) connectedBefore = true;
    return () => {
      cancelled = true;
      socket.off("connect", onConnect);
    };
  }, [socket, accountId, hasProfile]);

  const wildlifeUnlocked = snapshot?.state.quests.Q11?.status === "COMPLETED";
  const wildlifeAtSea = snapshot?.state.voyage.phase === "outbound" || snapshot?.state.voyage.phase === "returning";
  useEffect(() => {
    if (!socket || !accountId || !hasProfile || !wildlifeUnlocked || wildlifeAtSea) return;
    let cancelled = false;
    const activitySession = sessionRef.current;
    const sendActivity = () => {
      if (!socket.connected) return;
      void emitWithAck(socket, "wildlife:activity", { active: document.visibilityState === "visible" })
        .catch((error: unknown) => {
          if (!cancelled && activitySession === sessionRef.current) setErrorMessage(errorText(error));
        });
    };
    const onWildlife = (payload: unknown) => {
      try {
        const next = parseGameSnapshot(payload);
        setSnapshot((current) => mergeGameSnapshot(current, next));
      } catch (error: unknown) {
        setErrorMessage(errorText(error));
      }
    };
    socket.on("wildlife:state", onWildlife);
    socket.on("connect", sendActivity);
    document.addEventListener("visibilitychange", sendActivity);
    sendActivity();
    const timer = window.setInterval(sendActivity, 1_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sendActivity);
      socket.off("connect", sendActivity);
      socket.off("wildlife:state", onWildlife);
      if (socket.connected) {
        void emitWithAck(socket, "wildlife:activity", { active: false })
          .catch((error: unknown) => {
            if (activitySession === sessionRef.current) setErrorMessage(errorText(error));
          });
      }
    };
  }, [socket, accountId, hasProfile, wildlifeUnlocked, wildlifeAtSea]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const nameLayer = nameLayerRef.current;
    if (!canvas || !nameLayer || !accountId || !profileGender || !profileLandingRegion)
      return;
    let cancelled = false;
    let controller: IslandSceneController | undefined;
    const spawn =
      snapshotRef.current?.state.position ??
      LANDING_POSITIONS[profileLandingRegion];
    void import("../features/world/IslandScene")
      .then(({ createIslandScene }) => {
        if (cancelled) return undefined;
        return createIslandScene(canvas, profileGender, spawn, {
          onMove: (position) => {
            setPlayerPosition(position);
            const active = channelRef.current;
            if (active && distance(position, active.origin) > (isCraftChannel(active.action) ? 0.05 : 1)) {
              channelRef.current = null;
              setChannel(null);
              controllerRef.current?.setActivity(null);
              setSceneMessage(i18n.t(isCraftChannel(active.action) ? "messages.craftMoved" : "messages.gatherCancelled"));
            }
            const realtime = socketRef.current;
            if (!realtime?.connected) return;
            void emitWithAck<MoveResult>(realtime, "player:move", position)
              .then((result) => {
                if (cancelled) return;
                applyStamina(result.stamina, result.staminaRevision);
                if (result.coreCart && result.coreCartRevision !== undefined) {
                  controllerRef.current?.setCoreCart(result.coreCart, result.coreCartRevision);
                }
                if (result.accepted) return;
                if (result.reason === "STAMINA_EXHAUSTED") {
                  controllerRef.current?.setStamina(result.stamina, true);
                }
                controllerRef.current?.setPosition(result);
                setPlayerPosition({ x: result.x, z: result.z });
                if (result.reason) {
                  setSceneMessage(
                    translateErrorCode(result.reason, undefined, result.reason),
                  );
                }
              })
              .catch(() => {
                if (!cancelled) setErrorMessage(i18n.t("errors.moveSyncFailed"));
              });
          },
          onInteract: () => interactRef.current(),
          onSurveyReady: setSurveyReady,
          onSail: (direction) => sailRef.current(direction),
          onGuide: (info) => {
            setGuideInfo(info);
            if (info.ended === "arrived") {
              setSceneMessage(i18n.t("guide.arrived"));
            } else if (info.ended === "blocked") {
              setSceneMessage(i18n.t("guide.blocked"));
            }
          },
        }, nameLayer);
      })
      .then((created) => {
        if (!created) return;
        if (cancelled) {
          created.dispose();
          return;
        }
        controller = created;
        controllerRef.current = created;
        const latestPosition = snapshotRef.current?.state.position ?? spawn;
        created.setPosition(latestPosition);
        setPlayerPosition(latestPosition);
        created.setStamina(liveStaminaRef.current?.value ?? snapshotRef.current?.state.vitals.stamina ?? 100);
        setSceneReady(true);
        setSceneStatus(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setSceneStatus({ kind: "error", detail: errorText(error) });
      });
    return () => {
      cancelled = true;
      channelRef.current = null;
      controller?.dispose();
      controllerRef.current = null;
      setSceneReady(false);
    };
  }, [accountId, profileGender, profileLandingRegion, socketRef]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => hotkeyRef.current(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!sceneReady) return undefined;
    const target = window as Window & {
      __islandPerf?: () => PerfStats | null;
      __islandPosition?: () => Point | null;
      __islandActions?: () => PlacedAction[];
      __islandWorld?: () => unknown;
    };
    target.__islandPerf = () => controllerRef.current?.getPerfStats() ?? null;
    // Dev-only hook for automated browser playthroughs; the server still
    // validates every reported position.
    if (import.meta.env.DEV) {
      target.__islandPosition = () =>
        controllerRef.current?.getPosition() ?? null;
      target.__islandActions = () => actionsRef.current;
      target.__islandWorld = () => worldDebugRef.current;
    }
    return () => {
      delete target.__islandPerf;
      delete target.__islandPosition;
      delete target.__islandActions;
      delete target.__islandWorld;
    };
  }, [sceneReady]);

  // Active play time drives node regrowth and the storm preparation timer.
  useEffect(() => {
    if (!accountId || !hasProfile) return;
    let cancelled = false;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      void apiRequest("/game/heartbeat", parseGameSnapshot, { method: "POST" })
        .then((next) => {
          if (!cancelled) setSnapshot((current) => mergeGameSnapshot(current, next));
        })
        .catch((error: unknown) => {
          if (!cancelled) setErrorMessage(errorText(error));
        });
    };
    beat();
    const heartbeat = window.setInterval(beat, 10_000);
    const refreshVisible = () => {
      if (document.visibilityState !== "visible") return;
      void apiRequest("/game/state", parseGameSnapshot)
        .then((next) => {
          if (!cancelled) setSnapshot((current) => mergeGameSnapshot(current, next));
        })
        .catch((error: unknown) => {
          if (!cancelled) setErrorMessage(errorText(error));
        });
    };
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      cancelled = true;
      window.clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [accountId, hasProfile]);

  const activeQuestId = useMemo(() => findActiveQuest(snapshot), [snapshot]);
  const atSea = snapshot?.state.voyage.phase === "outbound" ||
    snapshot?.state.voyage.phase === "returning";
  const baseActions = useMemo(
    () => (snapshot ? getAvailableActions(snapshot, helperRange) : []),
    // Labels are translated when built, so rebuild on language change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot, language, helperRange],
  );
  const effectivePosition =
    playerPosition ??
    snapshot?.state.position ??
    (profileLandingRegion ? LANDING_POSITIONS[profileLandingRegion] : null);
  const actions = useMemo(
    () =>
      snapshot ? placeActions(snapshot, baseActions, effectivePosition).map((action) =>
        (action.target === "ex10_mark_west" || action.target === "ex10_mark_east") &&
        action.inRange && !action.disabled && !surveyReady
          ? { ...action, detail: t("exploration.surveyWait") }
          : action,
      ) : [],
    [snapshot, baseActions, effectivePosition, surveyReady, t],
  );
  const depleted = useMemo(
    () => (snapshot ? depletedNodeIds(snapshot.state) : new Set<string>()),
    [snapshot],
  );
  const closestNearbyAction = useMemo(
    () =>
      actions
        .filter((action) => action.point && action.inRange && !action.disabled)
        .sort((left, right) => (left.distance ?? 0) - (right.distance ?? 0))[0],
    [actions],
  );
  const handItem = snapshot?.state.equipment.hand ?? null;
  const quest = activeQuestId ? getQuest(activeQuestId, snapshot) : undefined;
  const missing = useMemo(
    () =>
      snapshot ? missingMaterials(baseActions, snapshot.state.inventory) : [],
    [snapshot, baseActions],
  );
  const campRegion =
    snapshot && isRegion(snapshot.state.flags.campRegion)
      ? snapshot.state.flags.campRegion
      : null;
  const nearPlanningBoard = Boolean(
    campRegion &&
      effectivePosition &&
      distance(campSitePosition(campRegion, "planning_board"), effectivePosition) <= 3,
  );
  const nearCampfire = Boolean(
    campRegion &&
      effectivePosition &&
      distance(campSitePosition(campRegion, "campfire"), effectivePosition) <= 3,
  );
  const waystationPoint = snapshot
    ? getInteractionPoint(snapshot.state, "waystation_deposit")
    : null;
  const nearWaystation = Boolean(
    waystationPoint && effectivePosition &&
      distance(waystationPoint, effectivePosition) <= waystationPoint.radius,
  );
  const cargoPoint = snapshot
    ? getInteractionPoint(snapshot.state, "cargo_deposit")
    : null;
  const nearCargo = Boolean(
    cargoPoint && effectivePosition &&
      distance(cargoPoint, effectivePosition) <= cargoPoint.radius,
  );
  const furnacePoint = snapshot
    ? getInteractionPoint(snapshot.state, "craft_item", "iron_bar")
    : null;
  const nearFurnace = Boolean(
    furnacePoint && effectivePosition &&
      distance(furnacePoint, effectivePosition) <= furnacePoint.radius,
  );
  const medicalPoint = snapshot
    ? getInteractionPoint(snapshot.state, "craft_item", "bandage")
    : null;
  const nearMedicalStation = Boolean(
    medicalPoint && effectivePosition &&
      distance(medicalPoint, effectivePosition) <= medicalPoint.radius,
  );
  const workshopPoint = snapshot
    ? getInteractionPoint(snapshot.state, "craft_item", "warm_coat")
    : null;
  const nearWorkshop = Boolean(
    workshopPoint && effectivePosition &&
      distance(workshopPoint, effectivePosition) <= workshopPoint.radius,
  );

  const guideTarget = useMemo(
    () =>
      snapshot && effectivePosition
        ? pickGuideTarget(
            actions,
            missing,
            snapshot.state,
            effectivePosition,
            depleted,
            trackedKey,
          )
        : null,
    [actions, missing, snapshot, effectivePosition, depleted, trackedKey],
  );
  const guideId = guideTarget?.id ?? null;
  const guideX = guideTarget?.x;
  const guideZ = guideTarget?.z;
  const guideStop = guideTarget?.stop;
  const nearbyNode = useMemo(
    () =>
      effectivePosition
        ? nodeForInteraction(effectivePosition, depleted,
          guideTarget?.kind === "resource" ? guideTarget.id.slice("node:".length) : undefined,
          Boolean(closestNearbyAction))
        : undefined,
    [effectivePosition, closestNearbyAction, depleted, guideTarget],
  );
  const nearbyAction =
    nearbyNode && guideTarget?.kind === "resource" && guideTarget.id === `node:${nearbyNode.id}`
      ? undefined
      : closestNearbyAction;

  useEffect(() => {
    const controller = controllerRef.current;
    if (!sceneReady || !controller) return;
    controller.setGuide(
      guideId !== null && guideX !== undefined && guideZ !== undefined && guideStop !== undefined
        ? { x: guideX, z: guideZ, stop: guideStop }
        : null,
    );
    if (pendingTravelRef.current && guideId !== null) {
      pendingTravelRef.current = false;
      if (!controller.setTravel(true)) {
        setSceneMessage(t("guide.noRoute"));
      }
    }
  }, [sceneReady, guideId, guideX, guideZ, guideStop, t]);

  useEffect(() => {
    controllerRef.current?.setTrailVisible(trailVisible);
  }, [sceneReady, trailVisible]);

  useEffect(() => {
    controllerRef.current?.setNamesVisible(namesVisible);
  }, [sceneReady, namesVisible]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4_000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!sceneMessage) return;
    const timer = window.setTimeout(() => setSceneMessage(""), 4_000);
    return () => window.clearTimeout(timer);
  }, [sceneMessage]);

  useEffect(() => {
    actionsRef.current = actions;
    worldDebugRef.current = snapshot
      ? {
          depleted: [...depleted],
          inventory: snapshot.state.inventory,
          hand: snapshot.state.equipment.hand,
          missing,
        }
      : null;
  }, [actions, snapshot, depleted, missing]);

  useEffect(() => {
    const controller = controllerRef.current;
    if (!sceneReady || !controller || !snapshot?.state.profile) return;
    controller.setWorld(deriveSceneWorld(snapshot, depleted));
    const markers = new Map<string, SceneMarker>();
    for (const action of baseActions) {
      if (action.disabled) continue;
      const point = getInteractionPoint(
        snapshot.state,
        action.action,
        action.target,
        action.choice,
      );
      if (!point || markers.has(point.id)) continue;
      markers.set(point.id, {
        id: point.id,
        x: point.x,
        z: point.z,
        tone: markerTone(action.action),
      });
    }
    controller.setMarkers([...markers.values()]);
  }, [sceneReady, snapshot, baseActions, depleted]);

  async function handleAuthenticated(next: Account): Promise<void> {
    const requestSession = ++sessionRef.current;
    setSession(requestSession);
    setNotice("");
    liveStaminaRef.current = null;
    setLiveStamina(null);
    setAccount(next);
    try {
      const state = await apiRequest("/game/state", parseGameSnapshot);
      if (requestSession === sessionRef.current) {
        setSnapshot((current) => mergeGameSnapshot(current, state));
      }
    } catch (error: unknown) {
      if (requestSession === sessionRef.current) setErrorMessage(errorText(error));
    }
  }

  async function logout(): Promise<void> {
    cancelChannel(false);
    setBusy("logout");
    setErrorMessage("");
    try {
      await apiRequest("/auth/logout", parseOk, { method: "POST" });
      sessionRef.current += 1;
      setSession(sessionRef.current);
      setAccount(null);
      setSnapshot(null);
      setInitializing(false);
      liveStaminaRef.current = null;
      setLiveStamina(null);
      setPlayerPosition(null);
      setInventoryOpen(false);
      setConstructionOpen(false);
      setMarketOpen(false);
      setNotice("");
      setSceneStatus({ kind: "loading" });
    } catch (error: unknown) {
      setErrorMessage(errorText(error));
    } finally {
      setBusy(null);
    }
  }

  async function executeAction(action: GameActionButton, retryVoyageMove = false): Promise<void> {
    if (channelRef.current) {
      setSceneMessage(t("messages.finishCurrentAction"));
      return;
    }
    const currentSnapshot = snapshotRef.current;
    if (!currentSnapshot) return;
    if ((action.target === "ex10_mark_west" || action.target === "ex10_mark_east") &&
        !controllerRef.current?.isSurveyReady()) {
      setErrorMessage(t("exploration.surveyWait"));
      return;
    }
    setBusy(action.action);
    setErrorMessage("");
    setNotice("");
    const scene = controllerRef.current;
    const position = scene?.getPosition() ?? effectivePosition;
    const command = {
      requestId: crypto.randomUUID(),
      action: action.action,
      ...(!["sail_move", "sail_step", "sail_physics", "sail_dock"].includes(action.action) && position
        ? position : {}),
      ...(action.target ? { target: action.target } : {}),
      ...(action.choice ? { choice: action.choice } : {}),
      ...(action.gender ? { gender: action.gender } : {}),
      ...(action.landingRegion ? { landingRegion: action.landingRegion } : {}),
    };
    const send = (version: number) => apiRequest("/game/command", parseGameSnapshot, {
      method: "POST",
      body: JSON.stringify({ ...command, expectedVersion: version }),
    });
    let baseSnapshot = currentSnapshot;
    let alreadyRefreshed = false;
    const plot = ["plant_crop", "water_crop", "harvest_crop"].includes(action.action)
      ? "farm"
      : ["plant_greenhouse", "water_greenhouse", "harvest_greenhouse"].includes(action.action)
        ? "greenhouse"
        : null;
    try {
      let next: GameSnapshot;
      try {
        next = await send(baseSnapshot.stateVersion);
      } catch (error: unknown) {
        if (!(error instanceof ApiError && error.status === 409 &&
          error.code === "STATE_CONFLICT" &&
          (plot || isOutputOrRecoveryAction(action) || isContextRetryAction(action) ||
            (action.action === "sail_move" && retryVoyageMove) || [
            "gather_resource", "craft_item", "fish", "collect_raw_water",
            "boil_water", "collect_far_water", "boil_far_water", "filter_water",
            "craft_receiver", "craft_handrail_rope", "cook_community_meal",
          ].includes(action.action) || (action.action === "advance_chapter" &&
            ["q15_repair_kit", "q20_smelt"].includes(action.target ?? ""))))) throw error;
        const refreshed = await loadSnapshot(session);
        alreadyRefreshed = true;
        const latest = refreshed && mergeGameSnapshot(snapshotRef.current, refreshed);
        if (!latest || latest.stateVersion <= baseSnapshot.stateVersion ||
          session !== sessionRef.current || !scene || !position ||
          controllerRef.current !== scene || distance(scene.getPosition(), position) > 0.05) throw error;
        if (plot && (
          latest.state[plot].planted !== baseSnapshot.state[plot].planted ||
          latest.state[plot].watered !== baseSnapshot.state[plot].watered ||
          latest.state[plot].growthSeconds !== baseSnapshot.state[plot].growthSeconds
        )) throw error;
        if (isOutputOrRecoveryAction(action) &&
          !canRetryOutputOrRecovery(action, baseSnapshot.state, latest.state)) throw error;
        if (isContextRetryAction(action) &&
          !canRetryWithContext(action, baseSnapshot.state, latest.state)) throw error;
        if (action.action === "sail_move" &&
          !canRetryVoyageMove(baseSnapshot.state, latest.state)) throw error;
        baseSnapshot = latest;
        alreadyRefreshed = false;
        next = await send(baseSnapshot.stateVersion);
      }
      const gained = Object.entries(next.state.inventory)
        .map(([item, amount]) => [item, amount - (baseSnapshot.state.inventory[item] ?? 0)] as const)
        .filter(([, amount]) => amount > 0)
        .map(([item, amount]) => `+${amount} ${itemDefinition(item).icon} ${itemName(item)}`);
      setSnapshot((current) => mergeGameSnapshot(current, next));
      if (action.action === "tow_raft" && next.state.position) {
        scene?.setPosition(next.state.position);
        setPlayerPosition(next.state.position);
      }
      const readableRecord =
        action.action === "advance_chapter" &&
        (action.target === "q13_linh" || action.target === "q18_read" ||
          action.target === "q27_record" || action.target?.startsWith("q20_record_"));
      if (!["sail_move", "sail_physics"].includes(action.action)) setNotice(
        action.action === "advance_exploration" && action.target === "ex10_share"
          ? t("exploration.journalCommunityResponse")
          : action.action === "advance_exploration" && action.target === "ex10_mark_west"
          ? t("exploration.surveyWestConversation")
          : action.action === "advance_exploration" && action.target === "ex10_mark_east"
          ? t("exploration.surveyEastConversation")
          : action.action === "advance_exploration" && action.target === "ex07_discuss"
          ? t("exploration.caveHistoryConversation")
          : action.action === "advance_exploration" && action.target === "ex07_discuss_an"
          ? t("exploration.caveAnConversation")
          : readableRecord
          ? t("messages.recordReady", { label: action.label })
          : gained.length > 0 &&
          action.action !== "unequip_item" &&
          action.action !== "equip_item"
          ? t("messages.gained", { label: action.label, items: gained.join(", ") })
          : t("messages.confirmed", { label: action.label }),
      );
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 409 && !alreadyRefreshed) {
        try {
          await loadSnapshot(session);
        } catch (refreshError: unknown) {
          setErrorMessage(errorText(refreshError));
          setBusy(null);
          return;
        }
      }
      setErrorMessage(errorText(error));
    } finally {
      setBusy(null);
    }
  }

  function startChannel(action: GameActionButton, label: string, duration: number): void {
    if (channelRef.current || busy) return;
    const origin = controllerRef.current?.getPosition();
    if (!origin) {
      setErrorMessage(t("messages.sceneNotReady"));
      return;
    }
    if (isCraftChannel(action)) {
      setNotice("");
      setSceneMessage("");
      setErrorMessage("");
    }
    const tool = action.action === "gather_resource" || action.action === "clear_linh_path";
    const next: GatherChannel = {
      action,
      label,
      origin,
      startedAt: performance.now(),
      duration,
    };
    channelRef.current = next;
    setChannel(next);
    controllerRef.current?.setActivity(
      tool && handItem ? "chop" : "gather",
    );
    window.setTimeout(() => {
      if (channelRef.current !== next) return;
      channelRef.current = null;
      setChannel(null);
      controllerRef.current?.setActivity(null);
      void executeAction(action);
    }, duration);
  }

  function cancelChannel(notify = true): void {
    const active = channelRef.current;
    if (!active) return;
    channelRef.current = null;
    setChannel(null);
    controllerRef.current?.setActivity(null);
    if (notify && isCraftChannel(active.action)) setSceneMessage(t("messages.craftCancelled"));
  }

  function gatherNode(node: ResourceNode): void {
    const kind = RESOURCE_KINDS[node.kind];
    if (kind.tool && handItem !== kind.tool) {
      const toolName = itemName(kind.tool);
      const owned = (snapshot?.state.inventory[kind.tool] ?? 0) > 0;
      setSceneMessage(
        owned
          ? t("messages.pressQForTool", { tool: toolName })
          : t("messages.craftTool", { tool: toolName }),
      );
      return;
    }
    startChannel(
      { action: "gather_resource", target: node.id, label: resourceVerb(node.kind) },
      resourceVerb(node.kind),
      kind.gatherMs,
    );
  }

  function cycleTool(): void {
    if (atSea) return;
    if (!snapshot || busy || channelRef.current) return;
    const next = nextTool(snapshot.state.inventory, handItem);
    if (!next) {
      setSceneMessage(
        handItem
          ? t("messages.onlyOneTool")
          : t("messages.noTool"),
      );
      return;
    }
    void executeAction({
      action: "equip_item",
      target: next,
      label: t("messages.holdTool", { tool: itemName(next) }),
    });
  }

  function toggleTravel(): void {
    if (atSea) return;
    const controller = controllerRef.current;
    if (!controller) return;
    if (guideInfo?.traveling) {
      controller.setTravel(false);
      return;
    }
    if (!guideTarget) {
      setSceneMessage(t("guide.noTarget"));
      return;
    }
    if (!controller.setTravel(true)) setSceneMessage(t("guide.noRoute"));
  }

  function travelToAction(action: PlacedAction): void {
    const key = actionKey(action);
    const controller = controllerRef.current;
    if (guideTarget?.id === `action:${key}` && sceneReady && controller) {
      setTrackedKey(key);
      controller.setGuide({ x: guideTarget.x, z: guideTarget.z, stop: guideTarget.stop });
      if (!controller.setTravel(true)) {
        setSceneMessage(t("guide.noRoute"));
      }
      return;
    }
    pendingTravelRef.current = true;
    setTrackedKey(key);
  }

  useEffect(() => {
    interactRef.current = () => {
      if (atSea || busy !== null || channelRef.current || marketOpen) return;
      if (inventoryOpen) setInventoryOpen(false);
      if (nearbyAction) {
        if (requiresChoiceReview(nearbyAction)) {
          setActionsOpen(true);
          return;
        }
        runAction(nearbyAction);
        return;
      }
      if (nearbyNode) {
        gatherNode(nearbyNode);
        return;
      }
      setSceneMessage(
        t("messages.nothingNearby"),
      );
    };
    hotkeyRef.current = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest("input, select, textarea"))
      ) {
        return;
      }
      if (event.code === "F3") {
        event.preventDefault();
        setPerfVisible((visible) => !visible);
      } else if (!hasProfile) {
        return;
      } else if (event.code === "Tab" && (inventoryOpen || (constructionOpen && !atSea))) {
        return;
      } else if (event.code === "Tab" || event.code === "KeyI") {
        event.preventDefault();
        setInventoryOpen((open) => !open);
        setConstructionOpen(false);
      } else if (event.code === "KeyB" && !event.repeat && !atSea) {
        setConstructionOpen((open) => !open);
        setInventoryOpen(false);
        setMapOpen(false);
        setMarketOpen(false);
      } else if (event.code === "Escape") {
        if (channelRef.current && isCraftChannel(channelRef.current.action)) cancelChannel();
        setInventoryOpen(false);
        setConstructionOpen(false);
        setMapOpen(false);
        setMarketOpen(false);
      } else if (event.code === "KeyM" && !event.repeat && !atSea && snapshot &&
        (snapshot.islandLevel >= 9 || snapshot.state.quests.Q09?.status === "ACTIVE" || snapshot.state.flags.ex01_start === true || snapshot.state.flags.ex02_start === true)) {
        setMapOpen((open) => !open);
        setConstructionOpen(false);
      } else if (event.code === "KeyQ" && !event.repeat) {
        cycleTool();
      } else if (event.code === "KeyJ") {
        setQuestExpanded((expanded) => !expanded);
      } else if (event.code === "KeyH") {
        setHelpOpen((open) => !open);
      } else if (event.code === "KeyF" && !event.repeat) {
        toggleTravel();
      } else if (event.code === "KeyG") {
        setTrailVisible((visible) => !visible);
      } else if (event.code === "KeyN" && !event.repeat && !atSea) {
        setNamesVisible((visible) => !visible);
      }
    };
  });

  async function submitProfile(
    gender: CharacterGender,
    landingRegion: LandingRegion,
  ): Promise<void> {
    await executeAction({
      action: "choose_profile",
      label: t("setup.actionLabel"),
      gender,
      landingRegion,
    });
  }

  async function refreshSnapshot(): Promise<void> {
    try {
      await loadSnapshot(session);
      if (session === sessionRef.current) setErrorMessage("");
    } catch (error: unknown) {
      if (session === sessionRef.current) setErrorMessage(errorText(error));
    }
  }

  useEffect(() => {
    sailRef.current = async (direction) => {
      if (!busy) await executeAction({ action: "sail_move", choice: direction, label: t("voyage.title") });
    };
  });
  const hintPosition = effectivePosition ?? { x: 0, z: 0 };

  function runAction(action: GameActionButton & { label: string }): void {
    if ((action.action === "set_tower_policy" || action.target === "q30_policy") &&
        action.choice !== snapshot?.state.flags.q29_policy_choice &&
        !window.confirm(t("power.confirmPolicy", { policy: t(`chapterChoices.${action.choice}`) }))) return;
    const channelMs = channelDuration(action);
    if (channelMs) startChannel(action, action.label, channelMs);
    else void executeAction(action);
  }

  return (
    <main className="game-shell">
      <TopBar
        account={account}
        apiStatus={apiStatus}
        realtimeStatus={realtimeStatus}
        islandLevel={snapshot?.islandLevel ?? null}
        loggingOut={busy === "logout"}
        logoutDisabled={busy !== null}
        onLogout={() => void logout()}
      />

      {errorMessage && (
        <div className="global-alert" role="alert">
          <span>{errorMessage}</span>
          <div className="global-alert-actions">
            {account && (
              <button
                className="text-button"
                type="button"
                onClick={() => void refreshSnapshot()}
              >
                {t("app.reloadState")}
              </button>
            )}
            <button className="text-button" type="button" onClick={() => setErrorMessage("")}>
              {t("app.dismissError")}
            </button>
          </div>
        </div>
      )}

      {initializing && (
        <div className="loading-panel">{t("app.checkingSession")}</div>
      )}

      {!initializing && !account && (
        <AuthScreen
          onAuthenticated={handleAuthenticated}
          onError={setErrorMessage}
        />
      )}

      {account && snapshot && !snapshot.state.profile && (
        <CharacterSetup busy={busy !== null} onSubmit={submitProfile} />
      )}

      {account && snapshot?.state.profile && (
        <section className="game-view" aria-label={t("hud.sceneLabel")}>
          <canvas
            ref={canvasRef}
            className="game-canvas"
            aria-label={t(atSea ? "voyage.controlsLabel" : "hud.canvasLabel")}
            tabIndex={0}
          />
          <div className="world-name-layer" ref={nameLayerRef} aria-label={t("worldNames.nearby")} />

          <div className="vitals" aria-label={t("vitals.label")}>
            {(["health", "stamina"] as const).map((stat) => (
              <div className="vitals-row" key={stat}>
                <span>{t(`vitals.${stat}`)}</span>
                <progress max={100} value={stat === "stamina" ? liveStamina?.value ?? snapshot.state.vitals.stamina : snapshot.state.vitals.health} aria-label={t(`vitals.${stat}`)} />
                <span>{Math.ceil(stat === "stamina" ? liveStamina?.value ?? snapshot.state.vitals.stamina : snapshot.state.vitals.health)}/100</span>
              </div>
            ))}
          </div>

          <WildlifeAttackWarning snapshot={snapshot} online={realtimeStatus === "online"} />

          <QuestTracker
            activeQuestId={activeQuestId}
            depleted={depleted}
            expanded={questExpanded}
            missing={missing}
            onToggle={() => setQuestExpanded(!questExpanded)}
            position={hintPosition}
            quest={quest}
            snapshot={snapshot}
          />

          <HudDock
            handItem={handItem}
            atSea={atSea}
            inventoryOpen={inventoryOpen}
            constructionOpen={constructionOpen}
            namesVisible={namesVisible}
            mapAvailable={snapshot.islandLevel >= 9 || activeQuestId === "Q09" || snapshot.state.flags.ex01_start === true || snapshot.state.flags.ex02_start === true}
            mapOpen={mapOpen}
            marketAvailable={snapshot.state.flags.q30_voyage === true}
            marketOpen={marketOpen}
            onCycleTool={cycleTool}
            onToggleInventory={() => { setInventoryOpen(!inventoryOpen); setConstructionOpen(false); }}
            onToggleConstruction={() => {
              setConstructionOpen(!constructionOpen);
              setInventoryOpen(false);
              setMapOpen(false);
              setMarketOpen(false);
            }}
            onToggleNames={() => setNamesVisible(!namesVisible)}
            onToggleMap={() => { setMapOpen(!mapOpen); setConstructionOpen(false); }}
            onToggleMarket={() => { setMarketOpen(!marketOpen); setConstructionOpen(false); }}
            region={snapshot.state.profile.landingRegion}
          />

          {marketOpen && snapshot.state.flags.q30_voyage === true && (
            <MarketPanel
              accountId={account.id}
              characterName={account.characterName}
              snapshot={snapshot}
              socket={socket}
              onClose={() => setMarketOpen(false)}
              onRefresh={async () => { await loadSnapshot(session); }}
            />
          )}

          {atSea &&
            (voyageOpen ? (
              <VoyagePanel
                voyage={snapshot.state.voyage}
                busy={busy !== null || channel !== null}
                error={errorMessage}
                speed={typeof snapshot.state.flags.q30Speed === "number" ? snapshot.state.flags.q30Speed : 0}
                lateral={typeof snapshot.state.flags.q30Lateral === "number" ? snapshot.state.flags.q30Lateral : 0}
                heading={typeof snapshot.state.flags.q30Heading === "number" ? snapshot.state.flags.q30Heading : 0}
                collision={typeof snapshot.state.flags.q30SailCollision === "string" ? snapshot.state.flags.q30SailCollision : undefined}
                onHide={() => setVoyageOpen(false)}
                onMove={(move, retry) => executeAction({ action: "sail_move", choice: move, label: t("voyage.title") }, retry)}
                onPhysics={(choice) => executeAction({ action: "sail_physics", choice, label: t("voyage.title") })}
                onDock={() => void executeAction({ action: "sail_dock", label: t("voyage.dock") })}
              />
            ) : (
              <button className="voyage-open" type="button" onClick={() => setVoyageOpen(true)}>
                {t("voyage.open")}
              </button>
            ))}

          {!atSea && mapOpen && (snapshot.islandLevel >= 9 || activeQuestId === "Q09" || snapshot.state.flags.ex01_start === true || snapshot.state.flags.ex02_start === true) && (
            <RegionMap
              snapshot={snapshot}
              position={hintPosition}
              actions={actions}
              busy={busy !== null || channel !== null}
              onAction={(action) => void executeAction(action)}
              onQuestAction={(action) => {
                if (!action.inRange) {
                  setMapOpen(false);
                  travelToAction(action);
                } else {
                  runAction(action);
                }
              }}
              onClose={() => setMapOpen(false)}
            />
          )}

          {inventoryOpen && (
            <InventoryPanel
              busy={busy !== null || channel !== null}
              characterName={account.characterName}
              nearPlanningBoard={nearPlanningBoard}
              nearCampfire={nearCampfire}
              nearFurnace={nearFurnace}
              nearMedicalStation={nearMedicalStation}
              nearWorkshop={nearWorkshop}
              nearWaystation={nearWaystation}
              nearCargo={nearCargo}
              onAction={runAction}
              onClose={() => setInventoryOpen(false)}
              snapshot={snapshot}
            />
          )}

          {!atSea && constructionOpen && (
            <ConstructionPanel
              actions={actions}
              busyAction={busy ?? (channel ? channel.action.action : null)}
              onRun={runAction}
              onTravel={(action) => { setConstructionOpen(false); travelToAction(action); }}
              onClose={() => setConstructionOpen(false)}
            />
          )}

          {!atSea && guideTarget && (
            <GuideChip
              info={guideInfo}
              onToggleTrail={() => setTrailVisible(!trailVisible)}
              onTravel={toggleTravel}
              raised={helpOpen}
              target={guideTarget}
              trailVisible={trailVisible}
            />
          )}

          {!atSea && <ActionPanel
            actions={actions}
            busyAction={busy ?? (channel ? channel.action.action : null)}
            helperRange={helperRange}
            onHelperRangeChange={setHelperRange}
            onRefresh={() => void refreshSnapshot()}
            onRun={runAction}
            onTravel={travelToAction}
            onToggle={() => setActionsOpen(!actionsOpen)}
            open={actionsOpen}
            state={snapshot.state}
          />}

          {(!atSea || channel !== null) && <InteractionPrompt
            channel={channel}
            handItem={handItem}
            onCancelChannel={() => cancelChannel()}
            nearbyAction={nearbyAction}
            nearbyNode={nearbyNode}
          />}

          {(notice || sceneMessage) && (
            <div className="toast-stack" role="status">
              {notice && <p>{notice}</p>}
              {sceneMessage && <p className="is-hint">{sceneMessage}</p>}
            </div>
          )}

          <SocialPanel
            account={account}
            socket={socket}
            status={realtimeStatus}
          />

          {perfVisible && (
            <PerfOverlay read={() => controllerRef.current?.getPerfStats()} />
          )}

          {sceneStatus && (
            <div className="scene-status" role="status">
              {sceneStatus.kind === "loading"
                ? t("status.sceneLoading")
                : t("status.sceneError", { error: sceneStatus.detail })}
            </div>
          )}
          <ControlHints open={helpOpen} onToggle={setHelpOpen} atSea={atSea} />
        </section>
      )}
    </main>
  );
}

function parseOk(value: unknown): { ok: true } {
  const record = asRecord(value);
  if (record?.ok !== true) throw new Error(i18n.t("errors.notConfirmed"));
  return { ok: true };
}

export default App;
