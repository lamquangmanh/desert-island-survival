import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PerfStats } from "../world/IslandScene";
import "./perf.css";

export function PerfOverlay({ read }: { read: () => PerfStats | undefined }) {
  const { t } = useTranslation();
  const [stats, setStats] = useState<PerfStats | undefined>(read);
  const readRef = useRef(read);
  useEffect(() => {
    readRef.current = read;
  });

  useEffect(() => {
    const timer = window.setInterval(() => setStats(readRef.current()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!stats) return null;
  return (
    <dl className="perf-overlay" aria-label={t("perf.label")}>
      <dt>{t("perf.fps")}</dt>
      <dd>{stats.fps.toFixed(0)}</dd>
      <dt>{t("perf.frameP95")}</dt>
      <dd>{stats.frameTimeP95Ms.toFixed(1)} ms</dd>
      <dt>{t("perf.drawCalls")}</dt>
      <dd>{stats.drawCalls}</dd>
      <dt>{t("perf.triangles")}</dt>
      <dd>{stats.activeTriangles.toLocaleString()}</dd>
      <dt>{t("perf.meshes")}</dt>
      <dd>{stats.activeMeshes}</dd>
      <dt>{t("perf.heap")}</dt>
      <dd>{stats.jsHeapMB === null ? "n/a" : `${stats.jsHeapMB.toFixed(0)} MB`}</dd>
      <dt>{t("perf.coldLoad")}</dt>
      <dd>{(stats.coldLoadMs / 1000).toFixed(2)} s</dd>
      <dt>{t("perf.sceneSetup")}</dt>
      <dd>{(stats.sceneSetupMs / 1000).toFixed(2)} s</dd>
    </dl>
  );
}
