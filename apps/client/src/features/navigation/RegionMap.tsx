import { useTranslation } from "react-i18next";
import type { GameSnapshot } from "../../shared/api/http";
import {
  CAMP_ANCHORS,
  CAVE_ENTRANCE,
  CAVE_SHALLOW,
  ISLAND_BOUND_X,
  ISLAND_BOUND_Z,
  ISLAND_RADIUS_X,
  ISLAND_RADIUS_Z,
  LAKE_CENTER,
  LAKE_SHORE,
  LATER_QUEST_POINTS,
  RESOURCE_NODE_BY_ID,
  campRegionOf,
  explorationTrackPosition,
  hasFloodLeadMarker,
  islandCoastScale,
  isInsideIsland,
  type Point,
} from "../../shared/game-data/world-layout";
import type { PlacedAction } from "../quests/placement";
import type { GameActionButton } from "../quests/quest-actions";
import "./region-map.css";

interface RegionMapProps {
  snapshot: GameSnapshot;
  position: Point;
  actions: PlacedAction[];
  busy: boolean;
  onAction: (action: GameActionButton) => void;
  onQuestAction: (action: PlacedAction) => void;
  onClose: () => void;
}

export function RegionMap({ snapshot, position, actions, busy, onAction, onQuestAction, onClose }: RegionMapProps) {
  const { t } = useTranslation();
  const region = campRegionOf(snapshot.state);
  const camp = region ? CAMP_ANCHORS[region] : CAMP_ANCHORS.center;
  const helperNode = snapshot.state.helper && snapshot.state.helper.status !== "finished"
    ? RESOURCE_NODE_BY_ID.get(snapshot.state.helper.nodeId)
    : undefined;
  const landmarks = [
    { id: "camp", point: camp },
    { id: "stream", point: LATER_QUEST_POINTS.stream_near },
    { id: "garden", point: LATER_QUEST_POINTS.garden },
    { id: "duy", point: LATER_QUEST_POINTS.duy_rescue },
  ];
  const discoveries = [
    ...(snapshot.state.flags.ex06_warning === true
      ? [{ id: "cave_entrance", point: CAVE_ENTRANCE }]
      : []),
    ...(snapshot.state.flags.cliffRockCleared === true
      ? [{ id: "western_cliff", point: LATER_QUEST_POINTS.western_cliff }]
      : []),
    ...(snapshot.state.flags.q12_lens === true
      ? [{ id: "observation", point: LATER_QUEST_POINTS.observation }]
      : []),
    ...(snapshot.state.flags.q13_map === true
      ? [{ id: "lagoon", point: LATER_QUEST_POINTS.lagoon }]
      : []),
    ...(snapshot.state.flags.q16_an === true || snapshot.state.flags.q16_mark === true
      ? [{ id: "flood", point: LATER_QUEST_POINTS.flood }]
      : []),
    ...(snapshot.state.flags.q18_signal === true
      ? [{ id: "old_shelter", point: LATER_QUEST_POINTS.old_shelter }]
      : []),
    ...(snapshot.state.flags.q19_marker_c === true
      ? [{ id: "plateau", point: LATER_QUEST_POINTS.plateau }]
      : []),
    ...(snapshot.state.flags.q21_marker === true
      ? [{ id: "center", point: LATER_QUEST_POINTS.center }]
      : []),
    ...(snapshot.state.flags.q23_entrance === true
      ? [{ id: "mine", point: LATER_QUEST_POINTS.mine }]
      : []),
    ...(snapshot.state.flags.q25_navigation === true
      ? [{ id: "tower", point: LATER_QUEST_POINTS.tower }]
      : []),
  ];
  const rawMarkers = snapshot.state.flags.userMapMarkers;
  const markers = Array.isArray(rawMarkers) ? rawMarkers.filter((value): value is string => typeof value === "string" && /^-?\d{1,3}:-?\d{1,3}$/.test(value)) : [];
  const toggle = (target: string) => onAction({ action: "set_map_marker", target, label: t("map.markerChanged") });
  const wildlifeWarning = snapshot.state.flags.ex01_mark === true && snapshot.state.profile
    ? explorationTrackPosition(snapshot.state.profile.landingRegion, "a")
    : null;
  const coast = Array.from({ length: 720 }, (_, index) => {
    const angle = index * Math.PI * 2 / 720;
    const scale = islandCoastScale(angle);
    return `${index === 0 ? "M" : "L"}${ISLAND_RADIUS_X * scale * Math.cos(angle)},${ISLAND_RADIUS_Z * scale * Math.sin(angle)}`;
  }).join(" ") + " Z";

  return (
    <section className="region-map" aria-label={t("map.title")}>
      <header>
        <h2>{t("map.title")}</h2>
        <button type="button" className="refresh-button" aria-label={t("map.close")} onClick={onClose}>×</button>
      </header>
      <p>{t("map.hint")}</p>
      <svg
        viewBox={`${-ISLAND_BOUND_X} ${-ISLAND_BOUND_Z} ${2 * ISLAND_BOUND_X} ${2 * ISLAND_BOUND_Z}`}
        role="img"
        aria-label={t("map.imageLabel")}
        onClick={(event) => {
          if (busy) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const x = Math.round(((event.clientX - rect.left) / rect.width * 2 - 1) * ISLAND_BOUND_X);
          const z = Math.round(((event.clientY - rect.top) / rect.height * 2 - 1) * ISLAND_BOUND_Z);
          if (isInsideIsland(x, z)) toggle(`${x}:${z}`);
        }}
      >
        <rect x={-ISLAND_BOUND_X} y={-ISLAND_BOUND_Z} width={2 * ISLAND_BOUND_X} height={2 * ISLAND_BOUND_Z} fill="#326b79" />
        <path d={coast} fill="#648d51" stroke="#d6c68b" strokeWidth="3" />
        {snapshot.state.flags.ex08_report === true && (
          <g aria-label={t("exploration.ex08SafeRoute")}>
            <line x1={CAVE_ENTRANCE.x} y1={CAVE_ENTRANCE.z} x2={CAVE_SHALLOW.x} y2={CAVE_SHALLOW.z}
              stroke="#bce6d0" strokeWidth="1.5" strokeDasharray="3 2" />
            <text x={CAVE_SHALLOW.x} y={CAVE_SHALLOW.z - 4}>{t("exploration.ex08SafeRoute")}</text>
          </g>
        )}
        {snapshot.state.flags.ex02_mark === true && (
          <g aria-label={t("exploration.lake")}>
            <line x1={LAKE_SHORE.x} y1={LAKE_SHORE.z} x2={camp.x} y2={camp.z} stroke="#bce6d0" strokeWidth="1" strokeDasharray="3 2" />
            <ellipse cx={LAKE_CENTER.x} cy={LAKE_CENTER.z} rx="8" ry="6" fill="#70c0be" />
            <text x={LAKE_SHORE.x + 5} y={LAKE_SHORE.z - 2}>{t("exploration.lake")}</text>
          </g>
        )}
        {snapshot.state.flags.q16_mark === true && snapshot.state.flags.q21_marker !== true && (
          <g aria-label={t("map.centerUnknown")}>
            <ellipse cx="12" cy="-5" rx="13" ry="10" fill="#c8d8c6" fillOpacity="0.5" stroke="#e5e9d8" strokeDasharray="2 2" />
            <text x="1" y="-5">{t("map.centerUnknown")}</text>
          </g>
        )}
        {landmarks.map(({ id, point }) => (
          <g key={id}>
            <circle cx={point.x} cy={point.z} r="2.5" fill={snapshot.state.flags[`mapPoint:${id}`] ? "#ffdf74" : "#b9bca6"} />
            <text x={point.x + 3} y={point.z - 2}>{t(`actions.mapPoints.${id}`)}</text>
          </g>
        ))}
        {discoveries.map(({ id, point }) => (
          <g key={id}>
            <circle cx={point.x} cy={point.z} r="2.5" fill="#ffdf74" />
            <text x={point.x + 3} y={point.z - 2}>{t(`places.${id}`)}</text>
          </g>
        ))}
        {snapshot.state.flags.q22_prepare === true && (
          <g aria-label={t("map.reefWarning")}>
            <circle cx={LATER_QUEST_POINTS.reef.x} cy={LATER_QUEST_POINTS.reef.z}
              r="4" fill="none" stroke="#ffb05b" strokeWidth="1.5" />
            <text x={LATER_QUEST_POINTS.reef.x + 5} y={LATER_QUEST_POINTS.reef.z - 2}>
              {t("map.reefWarning")}
            </text>
          </g>
        )}
        {wildlifeWarning && (
          <g aria-label={t("exploration.warning")}>
            <circle cx={wildlifeWarning.x} cy={wildlifeWarning.z} r="4" fill="none" stroke="#ffb05b" strokeWidth="1.5" />
            <text x={wildlifeWarning.x + 5} y={wildlifeWarning.z - 2}>{t("exploration.warning")}</text>
          </g>
        )}
        {helperNode && (
          <g>
            <circle cx={helperNode.x} cy={helperNode.z} r="3" fill="#86ddf7" stroke="#173c4a" strokeWidth="1" />
            <text x={helperNode.x + 4} y={helperNode.z - 3}>{t("exploration.helperMapMarker")}</text>
          </g>
        )}
        {markers.map((marker) => {
          const [x, z] = marker.split(":").map(Number);
          return <text key={marker} x={x} y={z} className="map-pin">◆</text>;
        })}
        <circle cx={position.x} cy={position.z} r="2" fill="#fff" stroke="#243445" strokeWidth="1" />
      </svg>
      {helperNode && (
        <p>{t("exploration.helperMapNote", { x: helperNode.x, z: helperNode.z })}</p>
      )}
      {snapshot.state.flags.q16_an === true && snapshot.state.flags.q16_mark !== true && (
        <div className="map-buttons">
          <button type="button" className="chip-button" disabled={busy || hasFloodLeadMarker(snapshot.state.flags.userMapMarkers)}
            onClick={() => toggle(`${LATER_QUEST_POINTS.flood.x}:${LATER_QUEST_POINTS.flood.z}`)}>
            {t("map.markFloodLead")}
          </button>
        </div>
      )}
      {actions.some((action) => action.action === "mark_region_point") && (
        <div className="map-buttons">
          {actions.filter((action) => action.action === "mark_region_point").map((action) => (
            <button type="button" className="chip-button" key={action.target} disabled={busy} onClick={() => onQuestAction(action)}>{action.label}</button>
          ))}
        </div>
      )}
      {markers.length > 0 && (
        <div className="map-buttons">
          {markers.map((marker) => (
            <button type="button" className="chip-button" disabled={busy} key={marker} onClick={() => toggle(marker)}>
              {t("map.removeMarker", { marker })}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
